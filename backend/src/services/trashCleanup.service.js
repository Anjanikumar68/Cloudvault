import mongoose from 'mongoose';
import env from '../config/env.js';
import File from '../models/File.model.js';
import Folder from '../models/Folder.model.js';
import { getStorageProvider } from './storage/index.js';

/**
 * Permanently cleans up soft-deleted files and folders older than `retentionDays`.
 * Processes records in batches, never touches active data (`isDeleted: false`),
 * and preserves metadata if physical storage cleanup fails (`storageCleanupPending: true`).
 */
export async function cleanupExpiredTrash({
  retentionDays = env.trashRetentionDays,
  batchSize = 50,
  now = new Date(),
  logger = console,
} = {}) {
  const validRetentionDays = Number.isFinite(retentionDays) && retentionDays > 0 ? retentionDays : 30;
  const cutoffDate = new Date(now.getTime() - validRetentionDays * 24 * 60 * 60 * 1000);
  const storageProvider = getStorageProvider();

  const failedFileIds = new Set();
  const blockedFolderIds = new Set();
  let deletedFilesCount = 0;
  let deletedFoldersCount = 0;

  while (true) {
    const excludeIds = Array.from(failedFileIds).map((id) => new mongoose.Types.ObjectId(id));
    const batch = await File.find({
      isDeleted: true,
      deletedAt: { $ne: null, $lte: cutoffDate },
      ...(excludeIds.length > 0 ? { _id: { $nin: excludeIds } } : {}),
    })
      .select('+storageKey +storageCleanupPending folderId')
      .limit(batchSize)
      .lean();

    if (batch.length === 0) break;

    const succeededIds = [];
    const batchFailedIds = [];

    for (const file of batch) {
      try {
        await storageProvider.deleteFile(file.storageKey);
        succeededIds.push(file._id);
      } catch (error) {
        failedFileIds.add(file._id.toString());
        batchFailedIds.push(file._id);
        if (file.folderId) {
          blockedFolderIds.add(file.folderId.toString());
        }
        logger.warn(
          `[Trash Cleanup] Storage deletion failed for file ${file._id}: ${error.message}`
        );
      }
    }

    if (succeededIds.length > 0) {
      const deleteRes = await File.deleteMany({
        _id: { $in: succeededIds },
        isDeleted: true,
      });
      deletedFilesCount += deleteRes.deletedCount;
    }

    if (batchFailedIds.length > 0) {
      await File.updateMany(
        { _id: { $in: batchFailedIds }, isDeleted: true },
        { $set: { storageCleanupPending: true } }
      );
    }
  }

  // Also avoid deleting any deleted folders still referenced by files whose cleanup failed
  if (blockedFolderIds.size > 0) {
    for (const blockedId of Array.from(blockedFolderIds)) {
      let current = await Folder.findOne({ _id: blockedId, isDeleted: true })
        .select('parentFolderId')
        .lean();
      while (current?.parentFolderId) {
        const parentStr = current.parentFolderId.toString();
        if (blockedFolderIds.has(parentStr)) break;
        const parentDoc = await Folder.findOne({ _id: current.parentFolderId, isDeleted: true })
          .select('parentFolderId')
          .lean();
        if (!parentDoc) break;
        blockedFolderIds.add(parentStr);
        current = parentDoc;
      }
    }
  }

  while (true) {
    const excludeFolderIds = Array.from(blockedFolderIds).map(
      (id) => new mongoose.Types.ObjectId(id)
    );
    const folderBatch = await Folder.find({
      isDeleted: true,
      deletedAt: { $ne: null, $lte: cutoffDate },
      ...(excludeFolderIds.length > 0 ? { _id: { $nin: excludeFolderIds } } : {}),
    })
      .select('_id')
      .limit(batchSize)
      .lean();

    if (folderBatch.length === 0) break;

    const batchIds = folderBatch.map((doc) => doc._id);
    const folderRes = await Folder.deleteMany({
      _id: { $in: batchIds },
      isDeleted: true,
    });
    deletedFoldersCount += folderRes.deletedCount;
  }

  return {
    retentionDays: validRetentionDays,
    cutoffDate: cutoffDate.toISOString(),
    deletedFilesCount,
    deletedFoldersCount,
    failedFilesCount: failedFileIds.size,
  };
}
