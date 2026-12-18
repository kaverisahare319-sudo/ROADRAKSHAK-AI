import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import mongoose from 'mongoose';
import sharp from 'sharp';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { MediaAsset } from '../models/MediaAsset.js';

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

  let thumbBuffer = buffer;
  try {
    thumbBuffer = await sharp(buffer)
      .rotate()
      .resize(400, 300, { fit: 'cover', withoutEnlargement: true })
      .jpeg({ quality: 80 })
      .toBuffer();
    await fs.writeFile(thumbPath, thumbBuffer);
  } catch (err) {
    logger.warn({ err: err.message }, 'Thumbnail resize failed, copying original');
    await fs.writeFile(thumbPath, buffer);
  }

  // Persist uploaded media in MongoDB when connected so serverless instances
  // (where /tmp is ephemeral and isolated) can serve and verify photos reliably.
  if (mongoose.connection.readyState === 1) {
    await MediaAsset.bulkWrite([
      {
        updateOne: {
          filter: { key: `originals/${originalName}` },
          update: {
            $set: {
              key: `originals/${originalName}`,
              contentType: mimetype || 'image/jpeg',
              data: buffer,
            },
          },
          upsert: true,
        },
      },
      {
        updateOne: {
          filter: { key: `thumbnails/${thumbName}` },
          update: {
            $set: {
              key: `thumbnails/${thumbName}`,
              contentType: 'image/jpeg',
              data: thumbBuffer,
            },
          },
          upsert: true,
        },
      },
    ]);
  }

  return {
    imageUrl: `/uploads/originals/${originalName}`,
    thumbnailUrl: `/uploads/thumbnails/${thumbName}`,
    originalPath,
  };
}

export async function loadMediaBuffer(relativeUploadPath) {
  const cleanRel = String(relativeUploadPath || '').replace(/^\/uploads\/?/, '').replace(/^\/+/, '');
  if (!cleanRel) return null;

  const primaryPath = path.resolve(env.uploadDir, cleanRel);
  try {
    return await fs.readFile(primaryPath);
  } catch {
    // Try bundled read-only uploads directory (e.g. seeded Nagpur images on Vercel)
    const bundledPath = path.resolve(process.cwd(), 'uploads', cleanRel);
    if (bundledPath !== primaryPath) {
      try {
        return await fs.readFile(bundledPath);
      } catch {
        // Fall through to MongoDB lookup
      }
    }
  }

  if (mongoose.connection.readyState === 1) {
    const asset = await MediaAsset.findOne({ key: cleanRel }).lean();
    if (asset?.data) {
      return Buffer.isBuffer(asset.data) ? asset.data : Buffer.from(asset.data.buffer || asset.data);
    }
  }

  return null;
}
