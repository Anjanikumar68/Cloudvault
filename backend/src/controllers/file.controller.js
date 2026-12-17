import {
  deleteFile as deleteFileService,
  getFileById,
  getFileStreamForAccess,
  listFiles as listFilesService,
  moveFile as moveFileService,
  renameFile as renameFileService,
  uploadFiles as uploadFilesService,
} from '../services/file.service.js';
import {
  validateFileObjectId,
  validateListFilesQuery,
  validateMoveFileInput,
  validateOptionalFolderId,
  validateRenameFileInput,
} from '../validators/file.validator.js';

function buildSafeContentDisposition(dispositionType, filename) {
  const asciiFallback = filename
    .replace(/[\r\n"]/g, '_')
    .replace(/[^\x20-\x7E]/g, '_');
  const encoded = encodeURIComponent(filename);
  return `${dispositionType}; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
}

/**
 * POST /api/files/upload
 */
export async function uploadFiles(req, res, next) {
  try {
    const uploadedFiles = [
      ...(req.files?.files || []),
      ...(req.files?.file || []),
    ];
    const folderId = validateOptionalFolderId(req.body?.folderId ?? req.query?.folderId);

    const files = await uploadFilesService({
      ownerId: req.user.id,
      folderId,
      uploadedFiles,
    });

    return res.status(201).json({
      success: true,
      message:
        files.length === 1 ? 'File uploaded successfully' : `${files.length} files uploaded successfully`,
      data: {
        files,
        file: files[0],
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/files
 */
export async function getFiles(req, res, next) {
  try {
    const queryOptions = validateListFilesQuery(req.query);
    const result = await listFilesService({
      ownerId: req.user.id,
      ...queryOptions,
    });

    return res.status(200).json({
      success: true,
      message: 'Files retrieved successfully',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/files/:id
 */
export async function getFile(req, res, next) {
  try {
    const fileId = validateFileObjectId(req.params.id, 'file ID');
    const file = await getFileById({
      fileId,
      ownerId: req.user.id,
    });

    return res.status(200).json({
      success: true,
      message: 'File retrieved successfully',
      data: { file },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/files/:id/download
 */
export async function downloadFile(req, res, next) {
  try {
    const fileId = validateFileObjectId(req.params.id, 'file ID');
    const { file, stream } = await getFileStreamForAccess({
      fileId,
      ownerId: req.user.id,
      previewOnly: false,
    });

    res.setHeader('Content-Type', file.mimeType);
    res.setHeader(
      'Content-Disposition',
      buildSafeContentDisposition('attachment', file.originalName)
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');

    stream.on('error', next);
    return stream.pipe(res);
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/files/:id/preview
 */
export async function previewFile(req, res, next) {
  try {
    const fileId = validateFileObjectId(req.params.id, 'file ID');
    const { file, stream } = await getFileStreamForAccess({
      fileId,
      ownerId: req.user.id,
      previewOnly: true,
    });

    res.setHeader('Content-Type', file.mimeType);
    res.setHeader(
      'Content-Disposition',
      buildSafeContentDisposition('inline', file.originalName)
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=300');

    stream.on('error', next);
    return stream.pipe(res);
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/files/:id/rename
 */
export async function renameFile(req, res, next) {
  try {
    const fileId = validateFileObjectId(req.params.id, 'file ID');
    const originalName = validateRenameFileInput(req.body);
    const file = await renameFileService({
      fileId,
      ownerId: req.user.id,
      originalName,
    });

    return res.status(200).json({
      success: true,
      message: 'File renamed successfully',
      data: { file },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/files/:id/move
 */
export async function moveFile(req, res, next) {
  try {
    const fileId = validateFileObjectId(req.params.id, 'file ID');
    const folderId = validateMoveFileInput(req.body);
    const file = await moveFileService({
      fileId,
      ownerId: req.user.id,
      folderId,
    });

    return res.status(200).json({
      success: true,
      message: 'File moved successfully',
      data: { file },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * DELETE /api/files/:id
 */
export async function deleteFile(req, res, next) {
  try {
    const fileId = validateFileObjectId(req.params.id, 'file ID');
    const result = await deleteFileService({
      fileId,
      ownerId: req.user.id,
    });

    return res.status(200).json({
      success: true,
      message: 'File deleted successfully',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}
