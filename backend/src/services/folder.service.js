import crypto from 'node:crypto';
import File from '../models/File.model.js';
import Folder from '../models/Folder.model.js';
import { ApiError } from '../utils/ApiError.js';

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Builds the breadcrumb chain from root down to `folder` for the authenticated owner.
 */
async function buildBreadcrumbs(folder, ownerId) {
  const trail = [];
  const visited = new Set();
  let current = folder;

  while (current) {
    const idStr = current._id.toString();
    if (visited.has(idStr)) break;
    visited.add(idStr);

    trail.unshift({
      id: idStr,
      name: current.name,
      parentFolderId: current.parentFolderId ? current.parentFolderId.toString() : null,
    });

    if (!current.parentFolderId) break;
    current = await Folder.findOne({
      _id: current.parentFolderId,
      ownerId,
      isDeleted: false,
    })
      .select('name parentFolderId')
      .lean();
  }

  return trail;
}

/**
 * Ensures no active duplicate folder name exists in the target parent for the owner.
 */
async function ensureUniqueFolderName({ ownerId, parentFolderId, name, excludeFolderId = null }) {
  const query = {
    ownerId,
    parentFolderId: parentFolderId ?? null,
    isDeleted: false,
    name: { $regex: `^${escapeRegex(name)}$`, $options: 'i' },
  };

  if (excludeFolderId) {
    query._id = { $ne: excludeFolderId };
  }

  const duplicate = await Folder.findOne(query).select('_id').lean();
  if (duplicate) {
    throw new ApiError(409, 'A folder with this name already exists in this location.');
  }
}

/**
 * Creates a new folder owned by `ownerId`.
 */
export async function createFolder({ ownerId, name, parentFolderId }) {
  if (parentFolderId) {
    const parentFolder = await Folder.findOne({
      _id: parentFolderId,
      ownerId,
      isDeleted: false,
    })
      .select('_id')
      .lean();

    if (!parentFolder) {
      throw new ApiError(404, 'Parent folder not found.');
    }
  }

  await ensureUniqueFolderName({ ownerId, parentFolderId, name });

  try {
    const folder = await Folder.create({
      name,
      ownerId,
      parentFolderId: parentFolderId ?? null,
    });
    return folder;
  } catch (error) {
    if (error?.code === 11000) {
      throw new ApiError(409, 'A folder with this name already exists in this location.');
    }
    throw error;
  }
}

/**
 * Lists active folders owned by `ownerId`, supporting parent filtering and search.
 */
export async function listFolders({ ownerId, parentFolderId, filterByParent, search }) {
  let parentFolder = null;

  if (filterByParent && parentFolderId) {
    parentFolder = await Folder.findOne({
      _id: parentFolderId,
      ownerId,
      isDeleted: false,
    });

    if (!parentFolder) {
      throw new ApiError(404, 'Parent folder not found.');
    }
  }

  const filter = {
    ownerId,
    isDeleted: false,
  };

  if (filterByParent) {
    filter.parentFolderId = parentFolderId ?? null;
  }

  if (search) {
    filter.name = { $regex: escapeRegex(search), $options: 'i' };
  }

  const folders = await Folder.find(filter).sort({ name: 1, createdAt: -1 });
  const breadcrumbs = parentFolder ? await buildBreadcrumbs(parentFolder, ownerId) : [];

  return {
    folders,
    parentFolder,
    breadcrumbs,
  };
}

/**
 * Retrieves a single active folder owned by `ownerId`, along with breadcrumbs and direct subfolders.
 */
export async function getFolderById({ folderId, ownerId }) {
  const folder = await Folder.findOne({
    _id: folderId,
    ownerId,
    isDeleted: false,
  });

  if (!folder) {
    throw new ApiError(404, 'Folder not found.');
  }

  const [breadcrumbs, subfolders] = await Promise.all([
    buildBreadcrumbs(folder, ownerId),
    Folder.find({
      ownerId,
      parentFolderId: folder._id,
      isDeleted: false,
    }).sort({ name: 1, createdAt: -1 }),
  ]);

  return {
    folder,
    breadcrumbs,
    subfolders,
  };
}

/**
 * Renames or moves an active folder owned by `ownerId`.
 */
export async function updateFolder({ folderId, ownerId, name, parentFolderId }) {
  const folder = await Folder.findOne({
    _id: folderId,
    ownerId,
    isDeleted: false,
  });

  if (!folder) {
    throw new ApiError(404, 'Folder not found.');
  }

  const targetName = name !== undefined ? name : folder.name;
  const targetParentId = parentFolderId !== undefined ? parentFolderId : folder.parentFolderId;

  if (parentFolderId !== undefined && String(targetParentId) !== String(folder.parentFolderId)) {
    if (targetParentId !== null) {
      const targetParent = await Folder.findOne({
        _id: targetParentId,
        ownerId,
        isDeleted: false,
      })
        .select('_id')
        .lean();

      if (!targetParent) {
        throw new ApiError(404, 'Target parent folder not found.');
      }

      const circular = await Folder.isSelfOrDescendant(folder._id, targetParentId, ownerId);
      if (circular) {
        throw new ApiError(400, 'Cannot move a folder into itself or one of its subfolders.');
      }
    }
  }

  await ensureUniqueFolderName({
    ownerId,
    parentFolderId: targetParentId,
    name: targetName,
    excludeFolderId: folder._id,
  });

  folder.name = targetName;
  folder.parentFolderId = targetParentId;

  try {
    await folder.save();
    return folder;
  } catch (error) {
    if (error?.code === 11000) {
      throw new ApiError(409, 'A folder with this name already exists in this location.');
    }
    throw error;
  }
}

/**
 * Soft-deletes a folder and all of its active nested subfolders owned by `ownerId`.
 * Non-empty folder hierarchies are soft-deleted together so no orphaned active subfolders remain.
 */
export async function softDeleteFolder({ folderId, ownerId }) {
  const rootFolder = await Folder.findOne({
    _id: folderId,
    ownerId,
    isDeleted: false,
  })
    .select('_id')
    .lean();

  if (!rootFolder) {
    throw new ApiError(404, 'Folder not found.');
  }

  const idsToDelete = [rootFolder._id];
  const queue = [rootFolder._id];
  const seen = new Set([rootFolder._id.toString()]);

  while (queue.length > 0) {
    const batch = queue.splice(0, 50);
    const children = await Folder.find({
      ownerId,
      parentFolderId: { $in: batch },
      isDeleted: false,
    })
      .select('_id')
      .lean();

    for (const child of children) {
      const childKey = child._id.toString();
      if (!seen.has(childKey)) {
        seen.add(childKey);
        idsToDelete.push(child._id);
        queue.push(child._id);
      }
    }
  }

  const deletedAt = new Date();
  const deletionBatchId = crypto.randomUUID();

  const result = await Folder.updateMany(
    {
      _id: { $in: idsToDelete },
      ownerId,
      isDeleted: false,
    },
    {
      $set: {
        isDeleted: true,
        deletedAt,
        deletedBy: ownerId,
        deletionBatchId,
      },
    }
  );

  // Soft-delete all active files inside the deleted folder hierarchy with the same deletionBatchId
  // Physical files remain in storage until permanent deletion or retention cleanup
  const fileUpdateResult = await File.updateMany(
    {
      ownerId,
      folderId: { $in: idsToDelete },
      isDeleted: false,
    },
    {
      $set: {
        isDeleted: true,
        deletedAt,
        deletedBy: ownerId,
        deletionBatchId,
      },
    }
  );

  return {
    deletedFolderId: rootFolder._id.toString(),
    deletedCount: result.modifiedCount,
    deletedFilesCount: fileUpdateResult.modifiedCount,
    deletedAt,
  };
}
