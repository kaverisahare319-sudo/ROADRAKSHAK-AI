import { Router } from 'express';
import {
  createReport,
  getReportById,
  listReports,
  listReportsQuerySchema,
  updateReportStatus,
  updateStatusBodySchema,
  verifyRepair,
} from '../controllers/reports.controller.js';
import { optionalAuth, requireAuth, requireRole } from '../middleware/auth.js';
import { uploadImage } from '../middleware/upload.js';
import { validateBody, validateQuery } from '../middleware/validate.js';

const router = Router();

router.post('/', optionalAuth, uploadImage.single('file'), createReport);
router.get('/', validateQuery(listReportsQuerySchema), listReports);
router.get('/:id', getReportById);
router.patch(
  '/:id/status',
  requireAuth,
  requireRole('authority'),
  validateBody(updateStatusBodySchema),
  updateReportStatus
);
router.post(
  '/:id/verify-repair',
  requireAuth,
  requireRole('authority'),
  uploadImage.single('file'),
  verifyRepair
);

export default router;
