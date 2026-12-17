import path from 'node:path';
import mongoose from 'mongoose';
import { storageConfig } from '../config/storage.js';
import { ApiError } from '../utils/ApiError.js';

const MAX_FILENAME_LENGTH = 255;

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function validateFileObjectId(id, label = 'file ID') {
  if (typeof id !== 'string' || !mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, `Invalid ${label}.`);
  }
  return id;
}

/**
 * Sanitizes an incoming filename to prevent path traversal, null bytes, and control characters.
 */
export function sanitizeFilename(rawName) {
  if (typeof rawName !== 'string') return '';
  const withoutBackslashes = rawName.replace(/\\/g, '/');
  const base = path.posix.basename(withoutBackslashes);
  const cleaned = base
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\.\.+/g, '.')
    .trim();
  return cleaned;
}

/**
 * Validates that both extension and MIME type are permitted and match each other.
 */
export function validateExtensionAndMime(originalName, mimeType) {
  const sanitized = sanitizeFilename(originalName);
  if (!sanitized || sanitized.startsWith('.')) {
    throw new ApiError(400, 'Invalid file name.');
  }

  if (sanitized.length > MAX_FILENAME_LENGTH) {
    throw new ApiError(400, `File name must not exceed ${MAX_FILENAME_LENGTH} characters.`);
  }

  const ext = path.extname(sanitized).slice(1).toLowerCase();
  if (!ext || !Object.hasOwn(storageConfig.allowedExtensionMimes, ext)) {
    throw new ApiError(400, `Unsupported file type "${ext || 'unknown'}".`);
  }

  const normalizedMime = typeof mimeType === 'string' ? mimeType.trim().toLowerCase() : '';
  const allowedMimes = storageConfig.allowedExtensionMimes[ext];
  if (!allowedMimes.includes(normalizedMime)) {
    throw new ApiError(400, 'File MIME type does not match the file extension.');
  }

  return {
    sanitizedName: sanitized,
    extension: ext,
    mimeType: normalizedMime,
  };
}

export function validateOptionalFolderId(folderId) {
  if (folderId === undefined || folderId === null || folderId === '' || folderId === 'null') {
    return null;
  }
  return validateFileObjectId(folderId, 'folder ID');
}

export function validateListFilesQuery(query) {
  const {
    folderId,
    search,
    page = '1',
    limit = '20',
    sortBy = 'createdAt',
    sortOrder = 'desc',
  } = query || {};

  let normalizedFolderId = null;
  let filterByFolder = true;

  if (folderId === 'all') {
    filterByFolder = false;
  } else if (
    folderId !== undefined &&
    folderId !== null &&
    folderId !== '' &&
    folderId !== 'null' &&
    folderId !== 'root'
  ) {
    normalizedFolderId = validateFileObjectId(folderId, 'folder ID');
  }

  let normalizedSearch = '';
  if (typeof search === 'string' && search.trim()) {
    normalizedSearch = search.trim().slice(0, MAX_FILENAME_LENGTH);
    if (folderId === undefined) {
      filterByFolder = false;
    }
  }

  const parsedPage = Math.max(1, Number.parseInt(String(page), 10) || 1);
  const parsedLimit = Math.min(100, Math.max(1, Number.parseInt(String(limit), 10) || 20));

  const allowedSortFields = {
    name: 'originalName',
    size: 'size',
    createdAt: 'createdAt',
  };
  const sortField = allowedSortFields[sortBy] || 'createdAt';
  const sortDirection = sortOrder === 'asc' ? 1 : -1;

  return {
    folderId: normalizedFolderId,
    filterByFolder,
    search: normalizedSearch,
    page: parsedPage,
    limit: parsedLimit,
    sortField,
    sortDirection,
  };
}

export function validateRenameFileInput(body) {
  if (!isPlainObject(body)) {
    throw new ApiError(400, 'Invalid request payload.');
  }

  if (typeof body.originalName !== 'string' || !body.originalName.trim()) {
    throw new ApiError(400, 'File name is required.');
  }

  if (
    body.originalName.includes('/') ||
    body.originalName.includes('\\') ||
    body.originalName.includes('\0')
  ) {
    throw new ApiError(400, 'File name contains invalid characters.');
  }

  const sanitized = sanitizeFilename(body.originalName);
  if (!sanitized || sanitized.length > MAX_FILENAME_LENGTH) {
    throw new ApiError(400, `File name must be between 1 and ${MAX_FILENAME_LENGTH} characters.`);
  }

  return sanitized;
}

export function validateMoveFileInput(body) {
  if (!isPlainObject(body)) {
    throw new ApiError(400, 'Invalid request payload.');
  }

  if (!Object.hasOwn(body, 'folderId')) {
    throw new ApiError(400, 'Destination folderId is required.');
  }

  return validateOptionalFolderId(body.folderId);
}
