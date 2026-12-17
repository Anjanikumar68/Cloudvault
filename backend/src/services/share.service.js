import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import env from '../config/env.js';
import { PREVIEWABLE_MIME_TYPES } from '../config/storage.js';
import File from '../models/File.model.js';
import Share from '../models/Share.model.js';
import User from '../models/User.model.js';
import { ApiError } from '../utils/ApiError.js';
import {
  generateShareToken,
  getLinkUnlockCookieName,
  hashShareToken,
  signLinkUnlockProof,
  verifyLinkUnlockProof,
} from '../utils/shareToken.js';
import { ACCESS_ROLES, resolveUserFileAccess } from './fileAccess.service.js';
import { getStorageProvider } from './storage/index.js';

const PASSWORD_SALT_ROUNDS = 12;

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getShareStatus(share) {
  if (!share.isActive) return 'revoked';
  if (share.expiresAt && new Date(share.expiresAt) <= new Date()) return 'expired';
  return 'active';
}

function sanitizePublicFile(file) {
  return {
    id: file._id.toString(),
    originalName: file.originalName,
    mimeType: file.mimeType,
    extension: file.extension,
    size: file.size,
    createdAt: file.createdAt,
  };
}

/**
 * Ensures the requesting user is the active owner of `fileId`.
 */
async function requireOwnedActiveFile(fileId, ownerId) {
  const { file, accessRole } = await resolveUserFileAccess({
    fileId,
    userId: ownerId,
    action: 'share',
  });

  if (accessRole !== ACCESS_ROLES.OWNER) {
    throw new ApiError(403, 'Only the file owner can manage sharing for this file.');
  }

  return file;
}

/**
 * Searches active registered users by email (excluding current user).
 */
export async function searchUsersByEmail({ query, currentUserId }) {
  if (typeof query !== 'string' || query.trim().length < 2) {
    return [];
  }

  const trimmed = query.trim().slice(0, 100);
  const users = await User.find({
    _id: { $ne: currentUserId },
    isActive: true,
    email: { $regex: escapeRegex(trimmed), $options: 'i' },
  })
    .select('name email avatar')
    .limit(5)
    .lean();

  return users.map((user) => ({
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    avatar: user.avatar || '',
  }));
}

/**
 * Shares an active file with a registered active user.
 */
export async function createUserShare({ ownerId, fileId, email, permission }) {
  await requireOwnedActiveFile(fileId, ownerId);

  const recipient = await User.findOne({ email, isActive: true })
    .select('name email avatar isActive')
    .lean();

  if (!recipient) {
    throw new ApiError(404, 'No active registered user found with that email.');
  }

  if (recipient._id.toString() === String(ownerId)) {
    throw new ApiError(400, 'You cannot share a file with yourself.');
  }

  const existingShare = await Share.findOne({
    fileId,
    sharedWithUserId: recipient._id,
    shareType: 'user',
    isActive: true,
  })
    .select('_id')
    .lean();

  if (existingShare) {
    throw new ApiError(409, 'This file is already shared with that user.');
  }

  try {
    const share = await Share.create({
      fileId,
      ownerId,
      sharedWithUserId: recipient._id,
      permission,
      shareType: 'user',
      isActive: true,
    });

    return {
      id: share._id.toString(),
      fileId: share.fileId.toString(),
      ownerId: share.ownerId.toString(),
      permission: share.permission,
      shareType: share.shareType,
      status: 'active',
      isActive: share.isActive,
      createdAt: share.createdAt,
      sharedWith: {
        id: recipient._id.toString(),
        name: recipient.name,
        email: recipient.email,
        avatar: recipient.avatar || '',
      },
    };
  } catch (error) {
    if (error?.code === 11000) {
      throw new ApiError(409, 'This file is already shared with that user.');
    }
    throw error;
  }
}

/**
 * Updates viewer/editor permission on an active user share (owner-only).
 */
export async function updateUserSharePermission({ shareId, ownerId, permission }) {
  const share = await Share.findOne({
    _id: shareId,
    ownerId,
    shareType: 'user',
    isActive: true,
  }).populate('sharedWithUserId', 'name email avatar');

  if (!share) {
    throw new ApiError(404, 'Active share record not found.');
  }

  share.permission = permission;
  await share.save();

  return {
    id: share._id.toString(),
    fileId: share.fileId.toString(),
    ownerId: share.ownerId.toString(),
    permission: share.permission,
    shareType: share.shareType,
    status: getShareStatus(share),
    isActive: share.isActive,
    createdAt: share.createdAt,
    updatedAt: share.updatedAt,
    sharedWith: share.sharedWithUserId
      ? {
          id: share.sharedWithUserId._id.toString(),
          name: share.sharedWithUserId.name,
          email: share.sharedWithUserId.email,
          avatar: share.sharedWithUserId.avatar || '',
        }
      : null,
  };
}

/**
 * Revokes an active user share (owner-only).
 */
export async function revokeUserShare({ shareId, ownerId }) {
  const share = await Share.findOne({
    _id: shareId,
    ownerId,
    shareType: 'user',
    isActive: true,
  });

  if (!share) {
    throw new ApiError(404, 'Active share record not found.');
  }

  share.isActive = false;
  share.revokedAt = new Date();
  await share.save();

  return {
    revokedShareId: share._id.toString(),
  };
}

/**
 * Lists user shares and share links configured for a file owned by `ownerId`.
 */
export async function listFileShares({ fileId, ownerId }) {
  await requireOwnedActiveFile(fileId, ownerId);

  const shares = await Share.find({ fileId, ownerId })
    .select('+passwordHash')
    .populate('sharedWithUserId', 'name email avatar')
    .sort({ createdAt: -1 })
    .lean();

  const userShares = [];
  const linkShares = [];

  for (const share of shares) {
    const status = getShareStatus(share);
    if (share.shareType === 'user') {
      userShares.push({
        id: share._id.toString(),
        fileId: share.fileId.toString(),
        permission: share.permission,
        shareType: 'user',
        status,
        isActive: share.isActive,
        createdAt: share.createdAt,
        sharedWith: share.sharedWithUserId
          ? {
              id: share.sharedWithUserId._id.toString(),
              name: share.sharedWithUserId.name,
              email: share.sharedWithUserId.email,
              avatar: share.sharedWithUserId.avatar || '',
            }
          : null,
      });
    } else {
      linkShares.push({
        id: share._id.toString(),
        fileId: share.fileId.toString(),
        permission: share.permission,
        shareType: 'link',
        status,
        hasPassword: Boolean(share.passwordHash),
        expiresAt: share.expiresAt,
        isActive: share.isActive,
        createdAt: share.createdAt,
      });
    }
  }

  return { userShares, linkShares };
}

/**
 * Lists active, non-expired files shared WITH the authenticated user.
 */
export async function listReceivedShares({ userId, search, page, limit, sortBy, sortDirection }) {
  const userObjectId = new mongoose.Types.ObjectId(userId);
  const now = new Date();
  const skip = (page - 1) * limit;

  const filesCollection = File.collection.name;
  const usersCollection = User.collection.name;

  const sortFieldMap = {
    name: 'file.originalName',
    size: 'file.size',
    sharedAt: 'createdAt',
  };
  const sortField = sortFieldMap[sortBy] || 'createdAt';

  const pipeline = [
    {
      $match: {
        sharedWithUserId: userObjectId,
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
    {
      $lookup: {
        from: usersCollection,
        localField: 'ownerId',
        foreignField: '_id',
        pipeline: [{ $project: { name: 1, email: 1, avatar: 1, isActive: 1 } }],
        as: 'owner',
      },
    },
    { $unwind: '$owner' },
    { $match: { 'owner.isActive': true } },
  ];

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    pipeline.push({
      $match: {
        $or: [
          { 'file.originalName': regex },
          { 'owner.name': regex },
          { 'owner.email': regex },
        ],
      },
    });
  }

  pipeline.push(
    { $sort: { [sortField]: sortDirection, _id: -1 } },
    {
      $facet: {
        items: [{ $skip: skip }, { $limit: limit }],
        totalCount: [{ $count: 'count' }],
      },
    }
  );

  const [aggregated] = await Share.aggregate(pipeline);
  const total = aggregated?.totalCount?.[0]?.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / limit));

  const shares = (aggregated?.items ?? []).map((doc) => ({
    id: doc._id.toString(),
    permission: doc.permission,
    shareType: doc.shareType,
    sharedAt: doc.createdAt,
    expiresAt: doc.expiresAt,
    file: {
      id: doc.file._id.toString(),
      originalName: doc.file.originalName,
      mimeType: doc.file.mimeType,
      extension: doc.file.extension,
      size: doc.file.size,
      createdAt: doc.file.createdAt,
    },
    owner: {
      id: doc.owner._id.toString(),
      name: doc.owner.name,
      email: doc.owner.email,
      avatar: doc.owner.avatar || '',
    },
  }));

  return {
    shares,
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
 * Lists shares created BY the authenticated user (user shares and/or link shares).
 */
export async function listSentShares({
  ownerId,
  search,
  page,
  limit,
  sortDirection,
  shareType,
}) {
  const ownerObjectId = new mongoose.Types.ObjectId(ownerId);
  const skip = (page - 1) * limit;

  const filesCollection = File.collection.name;
  const usersCollection = User.collection.name;

  const baseMatch = { ownerId: ownerObjectId };
  if (shareType === 'user' || shareType === 'link') {
    baseMatch.shareType = shareType;
  }

  const pipeline = [
    { $match: baseMatch },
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
        localField: 'sharedWithUserId',
        foreignField: '_id',
        pipeline: [{ $project: { name: 1, email: 1, avatar: 1 } }],
        as: 'recipient',
      },
    },
    {
      $addFields: {
        recipientDoc: { $arrayElemAt: ['$recipient', 0] },
      },
    },
  ];

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    pipeline.push({
      $match: {
        $or: [
          { 'file.originalName': regex },
          { 'recipientDoc.name': regex },
          { 'recipientDoc.email': regex },
        ],
      },
    });
  }

  pipeline.push(
    { $sort: { createdAt: sortDirection, _id: -1 } },
    {
      $facet: {
        items: [{ $skip: skip }, { $limit: limit }],
        totalCount: [{ $count: 'count' }],
      },
    }
  );

  const [aggregated] = await Share.aggregate(pipeline);
  const total = aggregated?.totalCount?.[0]?.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / limit));

  const shares = (aggregated?.items ?? []).map((doc) => ({
    id: doc._id.toString(),
    permission: doc.permission,
    shareType: doc.shareType,
    status: getShareStatus(doc),
    isActive: doc.isActive,
    hasPassword: Boolean(doc.passwordHash),
    expiresAt: doc.expiresAt,
    sharedAt: doc.createdAt,
    revokedAt: doc.revokedAt,
    file: {
      id: doc.file._id.toString(),
      originalName: doc.file.originalName,
      mimeType: doc.file.mimeType,
      extension: doc.file.extension,
      size: doc.file.size,
      createdAt: doc.file.createdAt,
    },
    sharedWith: doc.recipientDoc
      ? {
          id: doc.recipientDoc._id.toString(),
          name: doc.recipientDoc.name,
          email: doc.recipientDoc.email,
          avatar: doc.recipientDoc.avatar || '',
        }
      : null,
  }));

  return {
    shares,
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
 * Creates a secure viewer-only shareable link storing only the SHA-256 token hash.
 */
export async function createShareLink({ ownerId, fileId, expiresAt, password }) {
  await requireOwnedActiveFile(fileId, ownerId);

  const rawToken = generateShareToken();
  const tokenHash = hashShareToken(rawToken);
  const passwordHash = password ? await bcrypt.hash(password, PASSWORD_SALT_ROUNDS) : null;

  const share = await Share.create({
    fileId,
    ownerId,
    sharedWithUserId: null,
    permission: 'viewer',
    shareType: 'link',
    tokenHash,
    expiresAt: expiresAt ?? null,
    passwordHash,
    isActive: true,
  });

  return {
    share: {
      id: share._id.toString(),
      fileId: share.fileId.toString(),
      permission: share.permission,
      shareType: 'link',
      status: getShareStatus(share),
      hasPassword: Boolean(passwordHash),
      expiresAt: share.expiresAt,
      isActive: share.isActive,
      createdAt: share.createdAt,
    },
    shareToken: rawToken,
    shareUrl: `${env.frontendUrl.replace(/\/$/, '')}/share/${rawToken}`,
  };
}

/**
 * Revokes an active shareable link (owner-only).
 */
export async function revokeShareLink({ linkId, ownerId }) {
  const share = await Share.findOne({
    _id: linkId,
    ownerId,
    shareType: 'link',
    isActive: true,
  });

  if (!share) {
    throw new ApiError(404, 'Active share link not found.');
  }

  share.isActive = false;
  share.revokedAt = new Date();
  await share.save();

  return {
    revokedLinkId: share._id.toString(),
  };
}

async function resolveLinkShareAndFile({ rawToken, includeStorageKey = false }) {
  if (typeof rawToken !== 'string' || !rawToken.trim() || rawToken.length > 256) {
    throw new ApiError(404, 'Share link is invalid or has expired.');
  }

  const tokenHash = hashShareToken(rawToken.trim());
  const share = await Share.findOne({
    tokenHash,
    shareType: 'link',
  }).select('+tokenHash +passwordHash');

  if (!share || !share.isActive) {
    throw new ApiError(404, 'Share link is invalid or has expired.');
  }

  if (share.expiresAt && share.expiresAt <= new Date()) {
    throw new ApiError(404, 'Share link is invalid or has expired.');
  }

  let fileQuery = File.findOne({ _id: share.fileId, isDeleted: false });
  if (includeStorageKey) {
    fileQuery = fileQuery.select('+storageKey');
  }
  const file = await fileQuery;

  if (!file) {
    throw new ApiError(404, 'Share link is invalid or has expired.');
  }

  return { share, file };
}

function isLinkAuthorized({ share, cookies, headerPassword }) {
  if (!share.passwordHash) {
    return true;
  }

  const cookieName = getLinkUnlockCookieName(share._id);
  const proofCookie = cookies?.[cookieName];
  if (proofCookie && verifyLinkUnlockProof(proofCookie, share._id, share.tokenHash)) {
    return true;
  }

  if (typeof headerPassword === 'string' && headerPassword.length > 0) {
    return null; // Signal caller to bcrypt-compare headerPassword asynchronously
  }

  return false;
}

/**
 * Validates a public share link token without leaking file metadata when password protected.
 */
export async function getPublicShareMetadata({ rawToken, cookies, headerPassword }) {
  const { share, file } = await resolveLinkShareAndFile({ rawToken });
  const requiresPassword = Boolean(share.passwordHash);

  let authorized = isLinkAuthorized({ share, cookies, headerPassword });
  if (authorized === null) {
    authorized = await bcrypt.compare(headerPassword, share.passwordHash);
    if (!authorized) {
      throw new ApiError(401, 'Incorrect link password.');
    }
  }

  if (!authorized) {
    return {
      requiresPassword: true,
      isAuthorized: false,
      permission: 'viewer',
      expiresAt: share.expiresAt,
      file: null,
    };
  }

  return {
    requiresPassword,
    isAuthorized: true,
    permission: 'viewer',
    expiresAt: share.expiresAt,
    file: sanitizePublicFile(file),
  };
}

/**
 * Verifies password for a password-protected share link and issues an HttpOnly unlock cookie.
 */
export async function verifyPublicSharePassword({ rawToken, password }) {
  const { share, file } = await resolveLinkShareAndFile({ rawToken });

  if (!share.passwordHash) {
    return {
      requiresPassword: false,
      isAuthorized: true,
      file: sanitizePublicFile(file),
      cookie: null,
    };
  }

  if (typeof password !== 'string' || password.length === 0) {
    throw new ApiError(400, 'Password is required to access this link.');
  }

  const matches = await bcrypt.compare(password, share.passwordHash);
  if (!matches) {
    throw new ApiError(401, 'Incorrect link password.');
  }

  const cookieName = getLinkUnlockCookieName(share._id);
  const proofToken = signLinkUnlockProof(share._id, share.tokenHash);

  return {
    requiresPassword: false,
    isAuthorized: true,
    file: sanitizePublicFile(file),
    cookie: {
      name: cookieName,
      value: proofToken,
      options: {
        httpOnly: true,
        secure: env.nodeEnv === 'production',
        sameSite: 'lax',
        path: '/api/shares/link',
        maxAge: 2 * 60 * 60 * 1000,
      },
    },
  };
}

/**
 * Streams preview or download for an authorized public share link.
 */
export async function getPublicShareFileStream({
  rawToken,
  cookies,
  headerPassword,
  previewOnly = false,
}) {
  const { share, file } = await resolveLinkShareAndFile({
    rawToken,
    includeStorageKey: true,
  });

  let authorized = isLinkAuthorized({ share, cookies, headerPassword });
  if (authorized === null) {
    authorized = await bcrypt.compare(headerPassword, share.passwordHash);
  }

  if (!authorized) {
    throw new ApiError(401, 'Password verification is required to access this file.');
  }

  if (previewOnly && !PREVIEWABLE_MIME_TYPES.has(file.mimeType)) {
    throw new ApiError(400, 'Preview is only supported for PDF and image files.');
  }

  const storageProvider = getStorageProvider();
  const exists = await storageProvider.fileExists(file.storageKey);
  if (!exists) {
    throw new ApiError(404, 'File content not found in storage.');
  }

  const stream = await storageProvider.createReadStream(file.storageKey);
  return { file, stream };
}
