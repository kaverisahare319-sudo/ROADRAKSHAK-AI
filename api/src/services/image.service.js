import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import sharp from 'sharp';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

function extensionFromMime(mimetype) {
  if (mimetype === 'image/png') return 'png';
  if (mimetype === 'image/webp') return 'webp';
  return 'jpg';
}

export async function saveReportImage(buffer, mimetype = 'image/jpeg') {
  const uploadRoot = path.resolve(env.uploadDir);
  const originalsDir = path.join(uploadRoot, 'originals');
  const thumbsDir = path.join(uploadRoot, 'thumbnails');

  await fs.mkdir(originalsDir, { recursive: true });
  await fs.mkdir(thumbsDir, { recursive: true });

  const id = crypto.randomUUID();
  const ext = extensionFromMime(mimetype);
  const originalName = `${id}.${ext}`;
  const thumbName = `${id}-thumb.jpg`;

  const originalPath = path.join(originalsDir, originalName);
  const thumbPath = path.join(thumbsDir, thumbName);

  await fs.writeFile(originalPath, buffer);

  try {
    await sharp(buffer)
      .rotate()
      .resize(400, 300, { fit: 'cover', withoutEnlargement: true })
      .jpeg({ quality: 80 })
      .toFile(thumbPath);
  } catch (err) {
    logger.warn({ err: err.message }, 'Thumbnail resize failed, copying original');
    await fs.writeFile(thumbPath, buffer);
  }

  return {
    imageUrl: `/uploads/originals/${originalName}`,
    thumbnailUrl: `/uploads/thumbnails/${thumbName}`,
    originalPath,
  };
}
