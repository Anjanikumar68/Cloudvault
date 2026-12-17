import bcrypt from 'bcryptjs';
import File from '../models/File.model.js';
import Share from '../models/Share.model.js';
import { ApiError } from '../utils/ApiError.js';
import { hashShareToken, verifyLinkUnlockProof } from '../utils/shareToken.js';

export const ACCESS_ROLES = {
  OWNER: 'owner',
  EDITOR: 'editor',
  VIEWER: 'viewer',
  LINK_VIEWER: 'link_viewer',
};

const ROLE_ALLOWED_ACTIONS = {
  [ACCESS_ROLES.OWNER]: new Set(['read', 'preview', 'download', 'rename', 'move', 'delete', 'share']),
  [ACCESS_ROLES.EDITOR]: new Set(['read', 'preview', 'download', 'rename']),
  [ACCESS_ROLES.VIEWER]: new Set(['read', 'preview', 'download']),
  [ACCESS_ROLES.LINK_VIEWER]: new Set(['read', 'preview', 'download']),
};

/**
 * Centralized file access resolver for authenticated users.
 * Enforces owner, shared editor, and shared viewer permission boundaries.
 */
export async function resolveUserFileAccess({
  fileId,
  userId,
  action = 'read',
  includeStorageKey = false,
}) {
  let query = File.findOne({ _id: fileId, isDeleted: false });
  if (includeStorageKey) {
    query = query.select('+storageKey');
  }

  const file = await query;
  if (!file) {
    throw new ApiError(404, 'File not found.');
  }

  if (file.ownerId.toString() === String(userId)) {
    return {
      file,
      accessRole: ACCESS_ROLES.OWNER,
      share: null,
    };
  }

  const now = new Date();
  const share = await Share.findOne({
    fileId: file._id,
    sharedWithUserId: userId,
    shareType: 'user',
    isActive: true,
    $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
  }).lean();

  if (!share) {
    throw new ApiError(404, 'File not found.');
  }

  const accessRole =
    share.permission === ACCESS_ROLES.EDITOR ? ACCESS_ROLES.EDITOR : ACCESS_ROLES.VIEWER;

  if (!ROLE_ALLOWED_ACTIONS[accessRole].has(action)) {
    throw new ApiError(403, 'You do not have permission to perform this action.');
  }

  return {
    file,
    accessRole,
    share,
  };
}

/**
 * Centralized access resolver for public shareable links.
 * Validates SHA-256 token hash, active status, expiry, file status, and password protection.
 */
export async function resolvePublicLinkAccess({
  rawToken,
  password = null,
  unlockProofCookie = null,
  includeStorageKey = false,
}) {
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

  const requiresPassword = Boolean(share.passwordHash);
  let isAuthorized = !requiresPassword;

  if (requiresPassword) {
    if (unlockProofCookie && verifyLinkUnlockProof(unlockProofCookie, share._id, share.tokenHash)) {
      isAuthorized = true;
    } else if (typeof password === 'string' && password.length > 0) {
      const passwordMatches = await bcrypt.compare(password, share.passwordHash);
      if (!passwordMatches) {
        throw new ApiError(401, 'Incorrect link password.');
      }
      isAuthorized = true;
    }
  }

  return {
    share,
    file: isAuthorized ? file : null,
    accessRole: ACCESS_ROLES.LINK_VIEWER,
    requiresPassword,
    isAuthorized,
  };
}
