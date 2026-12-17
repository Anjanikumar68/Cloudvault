import {
  createFolder as createFolderService,
  getFolderById,
  listFolders as listFoldersService,
  softDeleteFolder,
  updateFolder as updateFolderService,
} from '../services/folder.service.js';
import {
  validateCreateFolderInput,
  validateListFoldersQuery,
  validateObjectId,
  validateUpdateFolderInput,
} from '../validators/folder.validator.js';

/**
 * POST /api/folders
 */
export async function createFolder(req, res, next) {
  try {
    const { name, parentFolderId } = validateCreateFolderInput(req.body);
    const folder = await createFolderService({
      ownerId: req.user.id,
      name,
      parentFolderId,
    });

    return res.status(201).json({
      success: true,
      message: 'Folder created successfully',
      data: { folder },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/folders
 */
export async function getFolders(req, res, next) {
  try {
    const { parentFolderId, filterByParent, search } = validateListFoldersQuery(req.query);
    const result = await listFoldersService({
      ownerId: req.user.id,
      parentFolderId,
      filterByParent,
      search,
    });

    return res.status(200).json({
      success: true,
      message: 'Folders retrieved successfully',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/folders/:id
 */
export async function getFolder(req, res, next) {
  try {
    const folderId = validateObjectId(req.params.id, 'folder ID');
    const result = await getFolderById({
      folderId,
      ownerId: req.user.id,
    });

    return res.status(200).json({
      success: true,
      message: 'Folder retrieved successfully',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/folders/:id
 */
export async function updateFolder(req, res, next) {
  try {
    const folderId = validateObjectId(req.params.id, 'folder ID');
    const updates = validateUpdateFolderInput(req.body);
    const folder = await updateFolderService({
      folderId,
      ownerId: req.user.id,
      ...updates,
    });

    return res.status(200).json({
      success: true,
      message: 'Folder updated successfully',
      data: { folder },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * DELETE /api/folders/:id
 */
export async function deleteFolder(req, res, next) {
  try {
    const folderId = validateObjectId(req.params.id, 'folder ID');
    const result = await softDeleteFolder({
      folderId,
      ownerId: req.user.id,
    });

    return res.status(200).json({
      success: true,
      message: 'Folder deleted successfully',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}
