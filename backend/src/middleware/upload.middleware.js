import multer from 'multer';
import { storageConfig } from '../config/storage.js';
import { getStorageProvider } from '../services/storage/index.js';
import { ApiError } from '../utils/ApiError.js';
import { validateExtensionAndMime } from '../validators/file.validator.js';

const storageProvider = getStorageProvider();

const diskStorage = multer.diskStorage({
  destination(_req, _file, cb) {
    cb(null, storageProvider.getUploadDirectory());
  },
  filename(_req, file, cb) {
    try {
      const { extension } = validateExtensionAndMime(file.originalname, file.mimetype);
      const storageKey = storageProvider.generateStorageKey(extension);
      cb(null, storageKey);
    } catch (error) {
      cb(error);
    }
  },
});

function fileFilter(_req, file, cb) {
  try {
    validateExtensionAndMime(file.originalname, file.mimetype);
    cb(null, true);
  } catch (error) {
    cb(error);
  }
}

const multerStorage =
  storageConfig.provider === 's3' ? multer.memoryStorage() : diskStorage;

const multerUpload = multer({
  storage: multerStorage,
  fileFilter,
  limits: {
    fileSize: storageConfig.maxFileSizeBytes,
    files: storageConfig.maxFilesPerUpload,
  },
});

/**
 * Middleware accepting multipart file uploads on field `files` or `file`,
 * normalizing Multer errors into consistent ApiError responses.
 */
export function uploadMiddleware(req, res, next) {
  const handler = multerUpload.fields([
    { name: 'files', maxCount: storageConfig.maxFilesPerUpload },
    { name: 'file', maxCount: storageConfig.maxFilesPerUpload },
  ]);

  handler(req, res, async (err) => {
    if (!err) {
      if (storageConfig.provider !== 's3') {
        return next();
      }

      const incomingFiles = [
        ...(req.files?.files || []),
        ...(req.files?.file || []),
      ];
      const uploadedS3Keys = [];

      try {
        for (const file of incomingFiles) {
          const { extension, mimeType } = validateExtensionAndMime(
            file.originalname,
            file.mimetype
          );
          const storageKey = storageProvider.generateStorageKey(extension);
          await storageProvider.uploadFile({
            storageKey,
            buffer: file.buffer,
            mimeType,
          });
          uploadedS3Keys.push(storageKey);
          file.filename = storageKey;
          delete file.buffer;
        }
        return next();
      } catch (uploadError) {
        await Promise.allSettled(
          uploadedS3Keys.map((key) => storageProvider.deleteFile(key))
        );
        return next(uploadError);
      }
    }

    const partialFiles = [
      ...(req.files?.files || []),
      ...(req.files?.file || []),
    ];
    if (partialFiles.length > 0) {
      await Promise.allSettled(
        partialFiles.map((file) =>
          file?.filename ? storageProvider.deleteFile(file.filename) : Promise.resolve()
        )
      );
    }

    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(
          new ApiError(
            413,
            `File exceeds the maximum allowed size of ${storageConfig.maxFileSizeMb} MB.`
          )
        );
      }
      if (err.code === 'LIMIT_FILE_COUNT') {
        return next(
          new ApiError(
            400,
            `You can upload at most ${storageConfig.maxFilesPerUpload} files at a time.`
          )
        );
      }
      return next(new ApiError(400, err.message || 'Invalid file upload request.'));
    }

    return next(err);
  });
}
