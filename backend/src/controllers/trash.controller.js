import {
  emptyTrashForUser,
  listTrashFiles,
  listTrashFolders,
  listUnifiedTrash,
  permanentlyDeleteFile,
  permanentlyDeleteFolder,
  restoreTrashFile,
  restoreTrashFolder,
} from '../services/trash.service.js';
import {
  validateTrashListQuery,
  validateTrashObjectId,
} from '../validators/trash.validator.js';

/**
 * GET /api/trash
 */
export async function getTrash(req, res, next) {
  try {
    const options = validateTrashListQuery(req.query);
    const result = await listUnifiedTrash({
      ownerId: req.user.id,
      ...options,
    });

    return res.status(200).json({
      success: true,
      message: 'Trash items retrieved successfully',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/trash/files
 */
export async function getTrashFiles(req, res, next) {
  try {
    const options = validateTrashListQuery(req.query);
    const result = await listTrashFiles({
      ownerId: req.user.id,
      ...options,
    });

    return res.status(200).json({
      success: true,
      message: 'Deleted files retrieved successfully',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/trash/folders
 */
export async function getTrashFolders(req, res, next) {
  try {
    const options = validateTrashListQuery(req.query);
    const result = await listTrashFolders({
      ownerId: req.user.id,
      ...options,
    });

    return res.status(200).json({
      success: true,
      message: 'Deleted folders retrieved successfully',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/trash/files/:id/restore
 */
export async function restoreFile(req, res, next) {
  try {
    const fileId = validateTrashObjectId(req.params.id, 'file ID');
    const result = await restoreTrashFile({
      fileId,
      ownerId: req.user.id,
    });

    return res.status(200).json({
      success: true,
      message: result.restoredToRoot
        ? 'File restored to root because its original folder is deleted.'
        : 'File restored successfully',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/trash/folders/:id/restore
 */
export async function restoreFolder(req, res, next) {
  try {
    const folderId = validateTrashObjectId(req.params.id, 'folder ID');
    const result = await restoreTrashFolder({
      folderId,
      ownerId: req.user.id,
    });

    return res.status(200).json({
      success: true,
      message: result.restoredToRoot
        ? 'Folder hierarchy restored to root because its parent folder is deleted.'
        : 'Folder hierarchy restored successfully',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * DELETE /api/trash/files/:id/permanent
 */
export async function permanentDeleteFile(req, res, next) {
  try {
    const fileId = validateTrashObjectId(req.params.id, 'file ID');
    const result = await permanentlyDeleteFile({
      fileId,
      ownerId: req.user.id,
    });

    return res.status(200).json({
      success: true,
      message: 'File permanently deleted',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * DELETE /api/trash/folders/:id/permanent
 */
export async function permanentDeleteFolder(req, res, next) {
  try {
    const folderId = validateTrashObjectId(req.params.id, 'folder ID');
    const result = await permanentlyDeleteFolder({
      folderId,
      ownerId: req.user.id,
    });

    return res.status(200).json({
      success: true,
      message:
        result.failedFilesCount > 0
          ? 'Folder partially deleted; some files could not be removed from storage and were kept for retry.'
          : 'Folder permanently deleted',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * DELETE /api/trash/empty
 */
export async function emptyTrash(req, res, next) {
  try {
    const result = await emptyTrashForUser(req.user.id);

    return res.status(200).json({
      success: true,
      message:
        result.failedFilesCount > 0
          ? 'Trash partially emptied; some files failed storage cleanup and remain queued for retry.'
          : 'Trash emptied successfully',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}
