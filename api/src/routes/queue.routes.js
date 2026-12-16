import { Router } from 'express';
import {
  getDashboardStats,
  getPriorityQueue,
  hotspotsQuerySchema,
  listHotspots,
  queueQuerySchema,
} from '../controllers/queue.controller.js';
import { validateQuery } from '../middleware/validate.js';

const router = Router();

router.get('/queue', validateQuery(queueQuerySchema), getPriorityQueue);
router.get('/stats', getDashboardStats);
router.get('/hotspots', validateQuery(hotspotsQuerySchema), listHotspots);

export default router;
