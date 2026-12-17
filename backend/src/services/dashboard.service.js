import mongoose from 'mongoose';
import File from '../models/File.model.js';
import Folder from '../models/Folder.model.js';
import Share from '../models/Share.model.js';
import User from '../models/User.model.js';

/**
 * Computes real dashboard statistics for the authenticated user from MongoDB.
 * Active storage usage excludes deleted files in Trash.
 */
export async function getDashboardStatsForUser(ownerId) {
  const ownerObjectId = new mongoose.Types.ObjectId(ownerId);
  const now = new Date();
  const filesCollection = File.collection.name;
  const usersCollection = User.collection.name;

  const [
    totalFolders,
    trashFoldersCount,
    trashFilesCount,
    fileStatsAgg,
    recentFileDocs,
    sharedWithMeAgg,
    sharedByMeAgg,
    recentSharesAgg,
  ] = await Promise.all([
    Folder.countDocuments({
      ownerId,
      isDeleted: false,
    }),
    Folder.countDocuments({
      ownerId,
      isDeleted: true,
    }),
    File.countDocuments({
      ownerId,
      isDeleted: true,
    }),
    File.aggregate([
      {
        $match: {
          ownerId: ownerObjectId,
          isDeleted: false,
        },
      },
      {
        $group: {
          _id: null,
          totalFiles: { $sum: 1 },
          totalStorageUsed: { $sum: '$size' },
        },
      },
    ]),
    File.find({
      ownerId,
      isDeleted: false,
    })
      .select('originalName mimeType extension size folderId storageProvider createdAt updatedAt')
      .populate('folderId', 'name')
      .sort({ createdAt: -1, _id: -1 })
      .limit(5)
      .lean(),
    Share.aggregate([
      {
        $match: {
          sharedWithUserId: ownerObjectId,
          shareType: 'user',
          isActive: true,
          $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
        },
      },
      {
        $lookup: {
          from: filesCollection,
          localField: 'fileId',
          foreignField: '_id',
          as: 'file',
        },
      },
      { $unwind: '$file' },
      { $match: { 'file.isDeleted': false } },
      { $count: 'count' },
    ]),
    Share.aggregate([
      {
        $match: {
          ownerId: ownerObjectId,
          isActive: true,
          $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
        },
      },
      {
        $lookup: {
          from: filesCollection,
          localField: 'fileId',
          foreignField: '_id',
          as: 'file',
        },
      },
      { $unwind: '$file' },
      { $match: { 'file.isDeleted': false } },
      { $count: 'count' },
    ]),
    Share.aggregate([
      {
        $match: {
          isActive: true,
          $and: [
            { $or: [{ ownerId: ownerObjectId }, { sharedWithUserId: ownerObjectId }] },
            { $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] },
          ],
        },
      },
      {
        $lookup: {
          from: filesCollection,
          localField: 'fileId',
          foreignField: '_id',
          as: 'file',
        },
      },
      { $unwind: '$file' },
      { $match: { 'file.isDeleted': false } },
      {
        $lookup: {
          from: usersCollection,
          localField: 'ownerId',
          foreignField: '_id',
          pipeline: [{ $project: { name: 1, email: 1 } }],
          as: 'owner',
        },
      },
      {
        $lookup: {
          from: usersCollection,
          localField: 'sharedWithUserId',
          foreignField: '_id',
          pipeline: [{ $project: { name: 1, email: 1 } }],
          as: 'recipient',
        },
      },
      { $sort: { createdAt: -1, _id: -1 } },
      { $limit: 5 },
    ]),
  ]);

  const fileSummary = fileStatsAgg[0] || { totalFiles: 0, totalStorageUsed: 0 };

  const recentFiles = recentFileDocs.map((file) => ({
    id: file._id.toString(),
    originalName: file.originalName,
    mimeType: file.mimeType,
    extension: file.extension,
    size: file.size,
    folderId: file.folderId?._id ? file.folderId._id.toString() : null,
    folderName: file.folderId?.name || 'Root',
    storageProvider: file.storageProvider,
    createdAt: file.createdAt,
    updatedAt: file.updatedAt,
  }));

  const recentShares = recentSharesAgg.map((doc) => {
    const isSent = doc.ownerId.toString() === ownerId.toString();
    const ownerDoc = doc.owner?.[0];
    const recipientDoc = doc.recipient?.[0];
    return {
      id: doc._id.toString(),
      direction: isSent ? 'sent' : 'received',
      shareType: doc.shareType,
      permission: doc.permission,
      fileId: doc.file._id.toString(),
      fileName: doc.file.originalName,
      counterparty: isSent
        ? doc.shareType === 'link'
          ? 'Public Link'
          : recipientDoc?.name || recipientDoc?.email || 'User'
        : ownerDoc?.name || ownerDoc?.email || 'Owner',
      sharedAt: doc.createdAt,
    };
  });

  return {
    totalFiles: fileSummary.totalFiles,
    totalFolders,
    totalStorageUsed: fileSummary.totalStorageUsed,
    recentFiles,
    trashFilesCount,
    trashFoldersCount,
    sharedWithMeCount: sharedWithMeAgg[0]?.count ?? 0,
    sharedByMeCount: sharedByMeAgg[0]?.count ?? 0,
    recentShares,
  };
}
