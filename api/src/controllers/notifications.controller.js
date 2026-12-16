import { z } from 'zod';
import { Notification } from '../models/Notification.js';
import { notFound } from '../utils/errors.js';

export const notificationsQuerySchema = z.object({
  unreadOnly: z
    .enum(['true', 'false', '1', '0'])
    .transform((v) => v === 'true' || v === '1')
    .optional()
    .default('false'),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

export async function listNotifications(req, res, next) {
  try {
    const q = req.validatedQuery || notificationsQuerySchema.parse(req.query);
    const filter = { userId: req.user.id };
    if (q.unreadOnly) {
      filter.read = false;
    }

    const [items, unreadCount] = await Promise.all([
      Notification.find(filter).sort({ createdAt: -1 }).limit(q.limit).lean(),
      Notification.countDocuments({ userId: req.user.id, read: false }),
    ]);

    return res.json({
      unreadCount,
      data: items,
    });
  } catch (err) {
    return next(err);
  }
}

export async function markNotificationRead(req, res, next) {
  try {
    const updated = await Notification.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.id },
      { $set: { read: true } },
      { new: true }
    );
    if (!updated) {
      throw notFound('Notification not found', 'NOTIFICATION_NOT_FOUND');
    }
    return res.json({ notification: updated });
  } catch (err) {
    return next(err);
  }
}
