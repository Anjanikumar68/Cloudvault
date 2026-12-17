import { Router } from 'express';
import {
  createLinkShare,
  downloadPublicLinkFile,
  getFileShares,
  getPublicLinkInfo,
  getReceivedShares,
  getSentShares,
  previewPublicLinkFile,
  revokeLinkShare,
  revokeShare,
  searchUsers,
  shareWithUser,
  updateSharePermission,
  verifyPublicLinkPassword,
} from '../controllers/share.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { shareLinkRateLimiter } from '../middleware/rateLimiter.middleware.js';

const router = Router();

// Public shareable link endpoints (rate-limited, no user login required)
router.get('/link/:token', shareLinkRateLimiter, getPublicLinkInfo);
router.post('/link/:token/verify', shareLinkRateLimiter, verifyPublicLinkPassword);
router.get('/link/:token/preview', shareLinkRateLimiter, previewPublicLinkFile);
router.get('/link/:token/download', shareLinkRateLimiter, downloadPublicLinkFile);

// Authenticated sharing & permission management endpoints
router.use(authenticate);

router.get('/users/search', searchUsers);
router.get('/received', getReceivedShares);
router.get('/sent', getSentShares);
router.get('/file/:fileId', getFileShares);

router.post('/link', createLinkShare);
router.delete('/link/:id', revokeLinkShare);

router.post('/', shareWithUser);
router.patch('/:id', updateSharePermission);
router.delete('/:id', revokeShare);

export default router;
