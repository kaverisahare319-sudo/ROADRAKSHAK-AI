import { z } from 'zod';
import {
  getRainOverride,
  getWeatherForLocation,
  setRainOverride,
} from '../services/weather.service.js';

const optionalBoolSchema = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .transform((v) => v === true || v === 'true' || v === '1')
  .optional();

export const weatherQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  override: optionalBoolSchema,
});

export const rainOverrideBodySchema = z.object({
  enabled: z.boolean(),
});

export async function getWeather(req, res, next) {
  try {
    const q = req.validatedQuery || weatherQuerySchema.parse(req.query);
    const data = await getWeatherForLocation(q.lat, q.lng, { override: q.override });
    return res.json(data);
  } catch (err) {
    return next(err);
  }
}

export function updateRainOverride(req, res) {
  const enabled = setRainOverride(req.body.enabled);
  return res.json({
    rainOverride: enabled,
    message: enabled
      ? 'Manual rain escalation override enabled for demos'
      : 'Manual rain escalation override disabled; using Open-Meteo forecast',
  });
}

export function readRainOverride(_req, res) {
  return res.json({ rainOverride: getRainOverride() });
}
