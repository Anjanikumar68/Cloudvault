import mongoose from 'mongoose';
import File from '../models/File.model.js';
import Folder from '../models/Folder.model.js';
import { getStorageProvider } from './storage/index.js';
import { ApiError } from '../utils/ApiError.js';

const TRASH_BATCH_SIZE = 50;

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function runInOptionalTransaction(work) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } catch (error) {
    if (
      error?.code === 20 ||
      /Transaction numbers are only allowed on a replica set/i.test(error?.message || '')
    ) {
      return work(null);
    }
    throw error;
  } finally {
    await session.endSession();
  }
}

/**
 * Lists unified deleted files and folders for `ownerId` sorted by deletion date.
 */
export async function listUnifiedTrash({ ownerId, search, page, limit, sortDirection }) {
  const ownerObjectId = new mongoose.Types.ObjectId(ownerId);
  const skip = (page - 1) * limit;
  const searchRegex = search ? new RegExp(escapeRegex(search), 'i') : null;

  const fileMatch = { ownerId: ownerObjectId, isDeleted: true };
  if (searchRegex) fileMatch.originalName = searchRegex;

  const folderMatch = { ownerId: ownerObjectId, isDeleted: true };
  if (searchRegex) folderMatch.name = searchRegex;

  const foldersCollection = Folder.collection.name;

  const [aggregated] = await File.aggregate([
    { $match: fileMatch },
    {
      $lookup: {
        from: foldersCollection,
        localField: 'folderId',
        foreignField: '_id',
        pipeline: [{ $project: { name: 1, isDeleted: 1 } }],
        as: 'parentDoc',
      },
    },
    {
      $project: {
        itemType: { $literal: 'file' },
        name: '$originalName',
        mimeType: '$mimeType',
        extension: '$extension',
        size: '$size',
        folderId: '$folderId',
        originalLocation: {
          $ifNull: [{ $arrayElemAt: ['$parentDoc.name', 0] }, 'Root'],
        },
        parentDeleted: {
          $ifNull: [{ $arrayElemAt: ['$parentDoc.isDeleted', 0] }, false],
        },
        deletedAt: { $ifNull: ['$deletedAt', { $ifNull: ['$updatedAt', '$createdAt'] }] },
        createdAt: '$createdAt',
      },
    },
    {
      $unionWith: {
        coll: foldersCollection,
        pipeline: [
          { $match: folderMatch },
          {
            $lookup: {
              from: foldersCollection,
              localField: 'parentFolderId',
              foreignField: '_id',
              pipeline: [{ $project: { name: 1, isDeleted: 1 } }],
              as: 'parentDoc',
            },
          },
          {
            $project: {
              itemType: { $literal: 'folder' },
              name: '$name',
              parentFolderId: '$parentFolderId',
              originalLocation: {
                $ifNull: [{ $arrayElemAt: ['$parentDoc.name', 0] }, 'Root'],
              },
              parentDeleted: {
                $ifNull: [{ $arrayElemAt: ['$parentDoc.isDeleted', 0] }, false],
              },
              deletedAt: { $ifNull: ['$deletedAt', { $ifNull: ['$updatedAt', '$createdAt'] }] },
              createdAt: '$createdAt',
            },
          },
        ],
      },
    },
    { $sort: { deletedAt: sortDirection, _id: -1 } },
    {
      $facet: {
        items: [{ $skip: skip }, { $limit: limit }],
        totalCount: [{ $count: 'count' }],
      },
    },
  ]);

  const total = aggregated?.totalCount?.[0]?.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / limit));

  const items = (aggregated?.items ?? []).map((doc) => ({
    id: doc._id.toString(),
    itemType: doc.itemType,
    name: doc.name,
    mimeType: doc.mimeType || null,
    extension: doc.extension || null,
    size: doc.size ?? null,
    folderId: doc.folderId ? doc.folderId.toString() : null,
    parentFolderId: doc.parentFolderId ? doc.parentFolderId.toString() : null,
    originalLocation: doc.originalLocation || 'Root',
    parentDeleted: Boolean(doc.parentDeleted),
    deletedAt: doc.deletedAt,
    createdAt: doc.createdAt,
  }));

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasMore: page < totalPages,
    },
  };
}

/**
 * Lists deleted files owned by `ownerId`.
 */
export async function listTrashFiles({ ownerId, search, page, limit, sortDirection }) {
  const filter = { ownerId, isDeleted: true };
  if (search) {
    filter.originalName = { $regex: escapeRegex(search), $options: 'i' };
  }

  const skip = (page - 1) * limit;
  const [docs, total] = await Promise.all([
    File.find(filter)
      .populate('folderId', 'name isDeleted')
      .sort({ deletedAt: sortDirection, updatedAt: sortDirection, _id: -1 })
      .skip(skip)
      .limit(limit),
    File.countDocuments(filter),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const files = docs.map((doc) => ({
    id: doc._id.toString(),
    itemType: 'file',
    name: doc.originalName,
    originalName: doc.originalName,
    mimeType: doc.mimeType,
    extension: doc.extension,
    size: doc.size,
    folderId: doc.folderId?._id ? doc.folderId._id.toString() : null,
    originalLocation: doc.folderId?.name || 'Root',
    parentDeleted: Boolean(doc.folderId?.isDeleted),
    deletedAt: doc.deletedAt || doc.updatedAt || doc.createdAt,
    createdAt: doc.createdAt,
  }));

  return {
    files,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasMore: page < totalPages,
    },
  };
}

/**
 * Lists deleted folders owned by `ownerId`.
 */
export async function listTrashFolders({ ownerId, search, page, limit, sortDirection }) {
  const filter = { ownerId, isDeleted: true };
  if (search) {
    filter.name = { $regex: escapeRegex(search), $options: 'i' };
  }

  const skip = (page - 1) * limit;
  const [docs, total] = await Promise.all([
    Folder.find(filter)
      .populate('parentFolderId', 'name isDeleted')
      .sort({ deletedAt: sortDirection, updatedAt: sortDirection, _id: -1 })
      .skip(skip)
      .limit(limit),
    Folder.countDocuments(filter),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const folders = docs.map((doc) => ({
    id: doc._id.toString(),
    itemType: 'folder',
    name: doc.name,
    parentFolderId: doc.parentFolderId?._id ? doc.parentFolderId._id.toString() : null,
    originalLocation: doc.parentFolderId?.name || 'Root',
    parentDeleted: Boolean(doc.parentFolderId?.isDeleted),
    deletedAt: doc.deletedAt || doc.updatedAt || doc.createdAt,
    createdAt: doc.createdAt,
  }));

  return {
    folders,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasMore: page < totalPages,
    },
  };
}

/**
 * Restores a deleted file owned by `ownerId`.
 * Policy: If the original folder is deleted or missing, restores the file to Root (`folderId = null`).
 * Refuses restore if physical storage content is missing.
 */
export async function restoreTrashFile({ fileId, ownerId }) {
  const file = await File.findOne({
    _id: fileId,
    ownerId,
    isDeleted: true,
  }).select('+storageKey +storageCleanupPending +deletionBatchId');

  if (!file) {
    throw new ApiError(404, 'Deleted file not found.');
  }

  const storageProvider = getStorageProvider();
  const exists = await storageProvider.fileExists(file.storageKey);
  if (!exists) {
    throw new ApiError(409, 'Cannot restore file because its stored file content is missing.');
  }

  let restoredToRoot = false;
  if (file.folderId) {
    const parentFolder = await Folder.findOne({
      _id: file.folderId,
      ownerId,
    })
      .select('_id isDeleted')
      .lean();

    if (!parentFolder || parentFolder.isDeleted) {
      file.folderId = null;
      restoredToRoot = true;
    }
  }

  file.isDeleted = false;
  file.deletedAt = null;
  file.deletedBy = null;
  file.deletionBatchId = null;
  file.storageCleanupPending = false;
  await file.save();

  return {
    file,
    restoredToRoot,
  };
}

/**
 * Restores a deleted folder hierarchy along with descendants and files
 * sharing the same `deletionBatchId`. Never restores independently deleted children.
 */
export async function restoreTrashFolder({ folderId, ownerId }) {
  const rootFolder = await Folder.findOne({
    _id: folderId,
    ownerId,
    isDeleted: true,
  }).select('+deletionBatchId');

  if (!rootFolder) {
    throw new ApiError(404, 'Deleted folder not found.');
  }

  let targetParentId = rootFolder.parentFolderId;
  let restoredToRoot = false;

  if (targetParentId) {
    const parent = await Folder.findOne({
      _id: targetParentId,
      ownerId,
    })
      .select('_id isDeleted')
      .lean();

    if (!parent || parent.isDeleted) {
      targetParentId = null;
      restoredToRoot = true;
    }
  }

  // Reject if an active folder with the same name already exists in the destination
  const nameConflict = await Folder.findOne({
    ownerId,
    parentFolderId: targetParentId ?? null,
    isDeleted: false,
    _id: { $ne: rootFolder._id },
    name: { $regex: `^${escapeRegex(rootFolder.name)}$`, $options: 'i' },
  })
    .select('_id')
    .lean();

  if (nameConflict) {
    throw new ApiError(
      409,
      `Cannot restore folder because an active folder named "${rootFolder.name}" already exists in this location.`
    );
  }

  const folderIdsToRestore = [rootFolder._id];
  const descendantFolderIds = [];

  if (rootFolder.deletionBatchId) {
    const queue = [rootFolder._id];
    const seen = new Set([rootFolder._id.toString()]);

    while (queue.length > 0) {
      const batch = queue.splice(0, TRASH_BATCH_SIZE);
      const children = await Folder.find({
        ownerId,
        parentFolderId: { $in: batch },
        isDeleted: true,
        deletionBatchId: rootFolder.deletionBatchId,
      })
        .select('_id')
        .lean();

      for (const child of children) {
        const key = child._id.toString();
        if (!seen.has(key)) {
          seen.add(key);
          folderIdsToRestore.push(child._id);
          descendantFolderIds.push(child._id);
          queue.push(child._id);
        }
      }
    }
  }

  const candidateFiles = rootFolder.deletionBatchId
    ? await File.find({
        ownerId,
        folderId: { $in: folderIdsToRestore },
        isDeleted: true,
        deletionBatchId: rootFolder.deletionBatchId,
      })
        .select('+storageKey +storageCleanupPending originalName')
        .lean()
    : [];

  const storageProvider = getStorageProvider();
  const eligibleFileIds = [];
  const skippedMissingFiles = [];

  for (const file of candidateFiles) {
    const exists = await storageProvider.fileExists(file.storageKey);
    if (exists) {
      eligibleFileIds.push(file._id);
    } else {
      skippedMissingFiles.push({
        id: file._id.toString(),
        originalName: file.originalName,
      });
    }
  }

  const restoredRoot = await runInOptionalTransaction(async (session) => {
    const sessionOpt = session ? { session } : {};

    await Folder.updateOne(
      { _id: rootFolder._id, ownerId, isDeleted: true },
      {
        $set: {
          parentFolderId: targetParentId ?? null,
          isDeleted: false,
          deletedAt: null,
          deletedBy: null,
          deletionBatchId: null,
        },
      },
      sessionOpt
    );

    if (descendantFolderIds.length > 0) {
      await Folder.updateMany(
        { _id: { $in: descendantFolderIds }, ownerId, isDeleted: true },
        {
          $set: {
            isDeleted: false,
            deletedAt: null,
            deletedBy: null,
            deletionBatchId: null,
          },
        },
        sessionOpt
      );
    }

    if (eligibleFileIds.length > 0) {
      await File.updateMany(
        { _id: { $in: eligibleFileIds }, ownerId, isDeleted: true },
        {
          $set: {
            isDeleted: false,
            deletedAt: null,
            deletedBy: null,
            deletionBatchId: null,
            storageCleanupPending: false,
          },
        },
        sessionOpt
      );
    }

    return Folder.findById(rootFolder._id, null, sessionOpt);
  });

  return {
    folder: restoredRoot,
    restoredFoldersCount: folderIdsToRestore.length,
    restoredFilesCount: eligibleFileIds.length,
    skippedMissingFilesCount: skippedMissingFiles.length,
    skippedMissingFiles,
    restoredToRoot,
  };
}

/**
 * Permanently deletes a single trashed file (physical storage first, then DB metadata).
 */
export async function permanentlyDeleteFile({ fileId, ownerId }) {
  const file = await File.findOne({
    _id: fileId,
    ownerId,
    isDeleted: true,
  }).select('+storageKey +storageCleanupPending');

  if (!file) {
    throw new ApiError(404, 'Deleted file not found.');
  }

  const storageProvider = getStorageProvider();
  try {
    await storageProvider.deleteFile(file.storageKey);
  } catch (error) {
    await File.updateOne(
      { _id: file._id, ownerId },
      { $set: { storageCleanupPending: true } }
    );
    throw new ApiError(
      500,
      `Failed to delete file from storage: ${error.message}. Metadata preserved for retry.`
    );
  }

  const deleteResult = await File.deleteOne({
    _id: file._id,
    ownerId,
    isDeleted: true,
  });

  return {
    deletedFileId: file._id.toString(),
    deletedFilesCount: deleteResult.deletedCount,
  };
}

/**
 * Permanently deletes a trashed folder, its deleted descendant folders, and their deleted files.
 * Preserves metadata if physical storage cleanup fails for any file so retry remains safe.
 */
export async function permanentlyDeleteFolder({ folderId, ownerId }) {
  const rootFolder = await Folder.findOne({
    _id: folderId,
    ownerId,
    isDeleted: true,
  })
    .select('_id parentFolderId')
    .lean();

  if (!rootFolder) {
    throw new ApiError(404, 'Deleted folder not found.');
  }

  const deletedFolderDocs = [rootFolder];
  const queue = [rootFolder._id];
  const seen = new Set([rootFolder._id.toString()]);

  while (queue.length > 0) {
    const batch = queue.splice(0, TRASH_BATCH_SIZE);
    const children = await Folder.find({
      ownerId,
      parentFolderId: { $in: batch },
      isDeleted: true,
    })
      .select('_id parentFolderId')
      .lean();

    for (const child of children) {
      const key = child._id.toString();
      if (!seen.has(key)) {
        seen.add(key);
        deletedFolderDocs.push(child);
        queue.push(child._id);
      }
    }
  }

  const deletedFolderIds = deletedFolderDocs.map((doc) => doc._id);
  const deletedFiles = await File.find({
    ownerId,
    folderId: { $in: deletedFolderIds },
    isDeleted: true,
  })
    .select('+storageKey +storageCleanupPending folderId')
    .lean();

  const storageProvider = getStorageProvider();
  const succeededFileIds = [];
  const failedFileIds = [];
  const blockedFolderIdSet = new Set();

  for (const file of deletedFiles) {
    try {
      await storageProvider.deleteFile(file.storageKey);
      succeededFileIds.push(file._id);
    } catch {
      failedFileIds.push(file._id);
      if (file.folderId) {
        blockedFolderIdSet.add(file.folderId.toString());
      }
    }
  }

  let deletedFilesCount = 0;
  if (succeededFileIds.length > 0) {
    const fileDelRes = await File.deleteMany({
      _id: { $in: succeededFileIds },
      ownerId,
      isDeleted: true,
    });
    deletedFilesCount = fileDelRes.deletedCount;
  }

  if (failedFileIds.length > 0) {
    await File.updateMany(
      { _id: { $in: failedFileIds }, ownerId, isDeleted: true },
      { $set: { storageCleanupPending: true } }
    );

    // Keep ancestor folders of blocked files so folder references remain intact for retry
    const folderMap = new Map(deletedFolderDocs.map((doc) => [doc._id.toString(), doc]));
    for (const blockedId of Array.from(blockedFolderIdSet)) {
      let current = folderMap.get(blockedId);
      while (current?.parentFolderId) {
        const parentStr = current.parentFolderId.toString();
        if (!folderMap.has(parentStr) || blockedFolderIdSet.has(parentStr)) break;
        blockedFolderIdSet.add(parentStr);
        current = folderMap.get(parentStr);
      }
    }
  }

  const deletableFolderIds = deletedFolderIds.filter(
    (id) => !blockedFolderIdSet.has(id.toString())
  );

  let deletedFoldersCount = 0;
  if (deletableFolderIds.length > 0) {
    const folderDelRes = await Folder.deleteMany({
      _id: { $in: deletableFolderIds },
      ownerId,
      isDeleted: true,
    });
    deletedFoldersCount = folderDelRes.deletedCount;
  }

  return {
    deletedFolderId: rootFolder._id.toString(),
    deletedFoldersCount,
    deletedFilesCount,
    failedFilesCount: failedFileIds.length,
  };
}

/**
 * Empties all deleted files and folders belonging to `ownerId` in safe batches.
 */
export async function emptyTrashForUser(ownerId) {
  const storageProvider = getStorageProvider();
  const failedFileIdStrings = new Set();
  const blockedFolderIdStrings = new Set();

  let deletedFilesCount = 0;
  let deletedFoldersCount = 0;

  while (true) {
    const excludeFileIds = Array.from(failedFileIdStrings).map(
      (id) => new mongoose.Types.ObjectId(id)
    );
    const batch = await File.find({
      ownerId,
      isDeleted: true,
      ...(excludeFileIds.length > 0 ? { _id: { $nin: excludeFileIds } } : {}),
    })
      .select('+storageKey folderId')
      .limit(TRASH_BATCH_SIZE)
      .lean();

    if (batch.length === 0) break;

    const succeededIds = [];
    const batchFailedIds = [];

    for (const file of batch) {
      try {
        await storageProvider.deleteFile(file.storageKey);
        succeededIds.push(file._id);
      } catch {
        const idStr = file._id.toString();
        failedFileIdStrings.add(idStr);
        batchFailedIds.push(file._id);
        if (file.folderId) {
          blockedFolderIdStrings.add(file.folderId.toString());
        }
      }
    }

    if (succeededIds.length > 0) {
      const res = await File.deleteMany({
        _id: { $in: succeededIds },
        ownerId,
        isDeleted: true,
      });
      deletedFilesCount += res.deletedCount;
    }

    if (batchFailedIds.length > 0) {
      await File.updateMany(
        { _id: { $in: batchFailedIds }, ownerId, isDeleted: true },
        { $set: { storageCleanupPending: true } }
      );
    }
  }

  // Also preserve ancestor folders of any blocked files
  if (blockedFolderIdStrings.size > 0) {
    for (const blockedId of Array.from(blockedFolderIdStrings)) {
      let current = await Folder.findOne({ _id: blockedId, ownerId, isDeleted: true })
        .select('parentFolderId')
        .lean();
      while (current?.parentFolderId) {
        const parentStr = current.parentFolderId.toString();
        if (blockedFolderIdStrings.has(parentStr)) break;
        const parentDoc = await Folder.findOne({
          _id: current.parentFolderId,
          ownerId,
          isDeleted: true,
        })
          .select('parentFolderId')
          .lean();
        if (!parentDoc) break;
        blockedFolderIdStrings.add(parentStr);
        current = parentDoc;
      }
    }
  }

  while (true) {
    const excludeFolderIds = Array.from(blockedFolderIdStrings).map(
      (id) => new mongoose.Types.ObjectId(id)
    );
    const folderBatch = await Folder.find({
      ownerId,
      isDeleted: true,
      ...(excludeFolderIds.length > 0 ? { _id: { $nin: excludeFolderIds } } : {}),
    })
      .select('_id')
      .limit(TRASH_BATCH_SIZE)
      .lean();

    if (folderBatch.length === 0) break;

    const batchIds = folderBatch.map((doc) => doc._id);
    const res = await Folder.deleteMany({
      _id: { $in: batchIds },
      ownerId,
      isDeleted: true,
    });
    deletedFoldersCount += res.deletedCount;
  }

  return {
    deletedFilesCount,
    deletedFoldersCount,
    failedFilesCount: failedFileIdStrings.size,
  };
}
