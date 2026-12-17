import { Router } from 'express';
import {
  deleteFile,
  downloadFile,
  getFile,
  getFiles,
  moveFile,
  previewFile,
  renameFile,
  uploadFiles,
} from '../controllers/file.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { uploadRateLimiter } from '../middleware/rateLimiter.middleware.js';
import { uploadMiddleware } from '../middleware/upload.middleware.js';

const router = Router();

router.use(authenticate);

router.post('/upload', uploadRateLimiter, uploadMiddleware, uploadFiles);
router.get('/', getFiles);
router.get('/:id', getFile);
router.get('/:id/download', downloadFile);
router.get('/:id/preview', previewFile);
router.patch('/:id/rename', renameFile);
router.patch('/:id/move', moveFile);
router.delete('/:id', deleteFile);

export default router;
