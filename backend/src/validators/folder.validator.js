import mongoose from 'mongoose';
import { ApiError } from '../utils/ApiError.js';

const MAX_FOLDER_NAME_LENGTH = 100;

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Validates a MongoDB ObjectId string.
 */
export function validateObjectId(id, label = 'folder ID') {
  if (typeof id !== 'string' || !mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, `Invalid ${label}.`);
  }
  return id;
}

function validateFolderName(name) {
  if (typeof name !== 'string' || !name.trim()) {
    throw new ApiError(400, 'Folder name is required.');
  }

  const trimmed = name.trim();
  if (trimmed.length > MAX_FOLDER_NAME_LENGTH) {
    throw new ApiError(400, `Folder name must not exceed ${MAX_FOLDER_NAME_LENGTH} characters.`);
  }

  if (trimmed.includes('\0') || trimmed.includes('/')) {
    throw new ApiError(400, 'Folder name contains invalid characters.');
  }

  return trimmed;
}

/**
 * Validates payload for POST /api/folders.
 * Never accepts ownerId from the client.
 */
export function validateCreateFolderInput(body) {
  if (!isPlainObject(body)) {
    throw new ApiError(400, 'Invalid request payload.');
  }

  const name = validateFolderName(body.name);
  let parentFolderId = null;

  if (body.parentFolderId !== undefined && body.parentFolderId !== null && body.parentFolderId !== '') {
    parentFolderId = validateObjectId(body.parentFolderId, 'parent folder ID');
  }

  return { name, parentFolderId };
}

/**
 * Validates query parameters for GET /api/folders.
 */
export function validateListFoldersQuery(query) {
  const { parentFolderId, search } = query || {};

  let normalizedParentId = null;
  let filterByParent = true;

  if (parentFolderId === 'all') {
    filterByParent = false;
  } else if (
    parentFolderId !== undefined &&
    parentFolderId !== null &&
    parentFolderId !== '' &&
    parentFolderId !== 'null' &&
    parentFolderId !== 'root'
  ) {
    normalizedParentId = validateObjectId(parentFolderId, 'parent folder ID');
  }

  let normalizedSearch = '';
  if (typeof search === 'string' && search.trim()) {
    normalizedSearch = search.trim().slice(0, MAX_FOLDER_NAME_LENGTH);
    if (parentFolderId === undefined) {
      filterByParent = false;
    }
  }

  return {
    parentFolderId: normalizedParentId,
    filterByParent,
    search: normalizedSearch,
  };
}

/**
 * Validates payload for PATCH /api/folders/:id.
 */
export function validateUpdateFolderInput(body) {
  if (!isPlainObject(body)) {
    throw new ApiError(400, 'Invalid request payload.');
  }

  const updates = {};

  if (body.name !== undefined) {
    updates.name = validateFolderName(body.name);
  }

  if (body.parentFolderId !== undefined) {
    if (body.parentFolderId === null || body.parentFolderId === '') {
      updates.parentFolderId = null;
    } else {
      updates.parentFolderId = validateObjectId(body.parentFolderId, 'parent folder ID');
    }
  }

  if (Object.keys(updates).length === 0) {
    throw new ApiError(400, 'Provide a folder name or parent folder to update.');
  }

  return updates;
}
