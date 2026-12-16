import { Router } from 'express';
import authRoutes from './auth.routes.js';
import detectRoutes from './detect.routes.js';
import healthRoutes from './health.routes.js';
import notificationsRoutes from './notifications.routes.js';
import queueRoutes from './queue.routes.js';
import reportsRoutes from './reports.routes.js';
import streamRoutes from './stream.routes.js';
import weatherRoutes from './weather.routes.js';

const router = Router();

router.use('/auth', authRoutes);
router.use('/detect', detectRoutes);
router.use('/reports', reportsRoutes);
router.use('/', queueRoutes); // /queue, /stats
router.use('/weather', weatherRoutes);
router.use('/notifications', notificationsRoutes);
router.use('/stream', streamRoutes);
router.use('/health', healthRoutes);

export default router;
