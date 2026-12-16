import { Router } from 'express';
import {
  getWeather,
  rainOverrideBodySchema,
  readRainOverride,
  updateRainOverride,
  weatherQuerySchema,
} from '../controllers/weather.controller.js';
import { validateBody, validateQuery } from '../middleware/validate.js';

const router = Router();

router.get('/', validateQuery(weatherQuerySchema), getWeather);
router.get('/override', readRainOverride);
router.post('/override', validateBody(rainOverrideBodySchema), updateRainOverride);

export default router;
