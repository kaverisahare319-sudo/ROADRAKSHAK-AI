import { Router } from 'express';
import {
  listNotifications,
  markNotificationRead,
  notificationsQuerySchema,
} from '../controllers/notifications.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validateQuery } from '../middleware/validate.js';

const router = Router();

router.get('/', requireAuth, validateQuery(notificationsQuerySchema), listNotifications);
router.patch('/:id/read', requireAuth, markNotificationRead);

export default router;
