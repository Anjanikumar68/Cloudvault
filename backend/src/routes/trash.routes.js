import { Router } from 'express';
import {
  emptyTrash,
  getTrash,
  getTrashFiles,
  getTrashFolders,
  permanentDeleteFile,
  permanentDeleteFolder,
  restoreFile,
  restoreFolder,
} from '../controllers/trash.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.use(authenticate);

router.get('/', getTrash);
router.get('/files', getTrashFiles);
router.get('/folders', getTrashFolders);
router.post('/files/:id/restore', restoreFile);
router.post('/folders/:id/restore', restoreFolder);
router.delete('/files/:id/permanent', permanentDeleteFile);
router.delete('/folders/:id/permanent', permanentDeleteFolder);
router.delete('/empty', emptyTrash);

export default router;
