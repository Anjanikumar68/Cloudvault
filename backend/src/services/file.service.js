import crypto from 'node:crypto';
import { PREVIEWABLE_MIME_TYPES, storageConfig } from '../config/storage.js';
import File from '../models/File.model.js';
import Folder from '../models/Folder.model.js';
import { resolveUserFileAccess } from './fileAccess.service.js';
import { getStorageProvider } from './storage/index.js';
import { ApiError } from '../utils/ApiError.js';
import { sanitizeFilename, validateExtensionAndMime } from '../validators/file.validator.js';

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function cleanupUploadedFiles(storageKeys) {
  const storageProvider = getStorageProvider();
  await Promise.allSettled(
    storageKeys.map((key) => (key ? storageProvider.deleteFile(key) : Promise.resolve()))
  );
}

/**
 * Saves uploaded files metadata in MongoDB after validating folder ownership.
 * Cleans up physical files from disk if validation or DB persistence fails.
 */
export async function uploadFiles({ ownerId, folderId, uploadedFiles }) {
  const storageKeys = uploadedFiles.map((file) => file.filename);

  if (!uploadedFiles || uploadedFiles.length === 0) {
    throw new ApiError(400, 'At least one file is required.');
  }

  try {
    if (folderId) {
      const targetFolder = await Folder.findOne({
        _id: folderId,
        ownerId,
        isDeleted: false,
      })
        .select('_id')
        .lean();

      if (!targetFolder) {
        throw new ApiError(404, 'Target folder not found.');
      }
    }

    const docsToCreate = uploadedFiles.map((file) => {
      const { sanitizedName, extension, mimeType } = validateExtensionAndMime(
        file.originalname,
        file.mimetype
      );

      return {
        originalName: sanitizeFilename(sanitizedName),
        storageKey: file.filename,
        mimeType,
        extension,
        size: file.size,
        ownerId,
        folderId: folderId ?? null,
        storageProvider: storageConfig.provider,
      };
    });

    const createdFiles = await File.create(docsToCreate);
    return Array.isArray(createdFiles) ? createdFiles : [createdFiles];
  } catch (error) {
    await cleanupUploadedFiles(storageKeys);
    throw error;
  }
}

/**
 * Lists active file metadata owned by `ownerId` with filtering, search, sorting, and pagination.
 */
export async function listFiles({
  ownerId,
  folderId,
  filterByFolder,
  search,
  page,
  limit,
  sortField,
  sortDirection,
}) {
  if (filterByFolder && folderId) {
    const folder = await Folder.findOne({
      _id: folderId,
      ownerId,
      isDeleted: false,
    })
      .select('_id')
      .lean();

    if (!folder) {
      throw new ApiError(404, 'Folder not found.');
    }
  }

  const filter = {
    ownerId,
    isDeleted: false,
  };

  if (filterByFolder) {
    filter.folderId = folderId ?? null;
  }

  if (search) {
    filter.originalName = { $regex: escapeRegex(search), $options: 'i' };
  }

  const skip = (page - 1) * limit;

  const [files, total] = await Promise.all([
    File.find(filter)
      .sort({ [sortField]: sortDirection, _id: -1 })
      .skip(skip)
      .limit(limit),
    File.countDocuments(filter),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / limit));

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
 * Retrieves active file metadata if the user is owner or has an active share.
 */
export async function getFileById({ fileId, userId, ownerId }) {
  const actorId = userId ?? ownerId;
  const { file } = await resolveUserFileAccess({
    fileId,
    userId: actorId,
    action: 'read',
  });

  return file;
}

/**
 * Resolves a safe readable stream and metadata for downloading or previewing a file.
 * Accessible to owner, shared viewer, and shared editor.
 */
export async function getFileStreamForAccess({
  fileId,
  userId,
  ownerId,
  previewOnly = false,
}) {
  const actorId = userId ?? ownerId;
  const { file } = await resolveUserFileAccess({
    fileId,
    userId: actorId,
    action: previewOnly ? 'preview' : 'download',
    includeStorageKey: true,
  });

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

/**
 * Renames a file's metadata (`originalName`) without modifying physical storage.
 * Permitted for owner and shared editors; denied for viewers.
 */
export async function renameFile({ fileId, userId, ownerId, originalName }) {
  const actorId = userId ?? ownerId;
  const { file } = await resolveUserFileAccess({
    fileId,
    userId: actorId,
    action: 'rename',
  });

  file.originalName = originalName;
  await file.save();
  return file;
}

/**
 * Moves a file to another active folder owned by `ownerId`, or to root (`null`).
 * Strictly owner-only.
 */
export async function moveFile({ fileId, userId, ownerId, folderId }) {
  const actorId = userId ?? ownerId;
  const { file } = await resolveUserFileAccess({
    fileId,
    userId: actorId,
    action: 'move',
  });

  if (folderId !== null) {
    const destinationFolder = await Folder.findOne({
      _id: folderId,
      ownerId: actorId,
      isDeleted: false,
    })
      .select('_id')
      .lean();

    if (!destinationFolder) {
      throw new ApiError(404, 'Destination folder not found.');
    }
  }

  file.folderId = folderId;
  await file.save();
  return file;
}

/**
 * Soft-deletes file metadata into Trash while preserving the physical file
 * in storage for potential recovery until permanent deletion.
 * Strictly owner-only.
 */
export async function deleteFile({ fileId, userId, ownerId }) {
  const actorId = userId ?? ownerId;
  const { file } = await resolveUserFileAccess({
    fileId,
    userId: actorId,
    action: 'delete',
  });

  const deletedAt = new Date();
  file.isDeleted = true;
  file.deletedAt = deletedAt;
  file.deletedBy = actorId;
  file.deletionBatchId = crypto.randomUUID();
  await file.save();

  return {
    deletedFileId: file._id.toString(),
    deletedAt,
  };
}
