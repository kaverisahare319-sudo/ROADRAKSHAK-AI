import { Router } from 'express';
import { detectFrame, detectVideo } from '../controllers/detect.controller.js';
import { optionalAuth } from '../middleware/auth.js';
import { detectRateLimiter } from '../middleware/rateLimit.js';
import { uploadImage, uploadVideo } from '../middleware/upload.js';

const router = Router();

router.post('/frame', detectRateLimiter, optionalAuth, uploadImage.single('file'), detectFrame);
router.post('/video', detectRateLimiter, optionalAuth, uploadVideo.single('file'), detectVideo);

export default router;
