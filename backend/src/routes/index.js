import { Router } from 'express';
import authRoutes from './auth.routes.js';
import dashboardRoutes from './dashboard.routes.js';
import fileRoutes from './file.routes.js';
import folderRoutes from './folder.routes.js';
import healthRoutes from './health.routes.js';
import shareRoutes from './share.routes.js';
import trashRoutes from './trash.routes.js';

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/folders', folderRoutes);
router.use('/files', fileRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/trash', trashRoutes);
router.use('/shares', shareRoutes);

export default router;
