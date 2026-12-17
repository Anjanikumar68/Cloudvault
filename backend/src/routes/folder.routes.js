import { Router } from 'express';
import {
  createFolder,
  deleteFolder,
  getFolder,
  getFolders,
  updateFolder,
} from '../controllers/folder.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.use(authenticate);

router.post('/', createFolder);
router.get('/', getFolders);
router.get('/:id', getFolder);
router.patch('/:id', updateFolder);
router.delete('/:id', deleteFolder);

export default router;
