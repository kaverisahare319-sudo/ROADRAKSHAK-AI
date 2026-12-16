import multer from 'multer';
import { env } from '../config/env.js';
import { badRequest } from '../utils/errors.js';

const ALLOWED_IMAGE_MIME = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const ALLOWED_VIDEO_MIME = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-msvideo',
  'video/avi',
]);

export const uploadImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.maxImageSizeBytes, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_IMAGE_MIME.has(file.mimetype)) {
      return cb(
        badRequest(
          `Unsupported image MIME type '${file.mimetype}'. Allowed: JPEG, PNG, WebP`,
          { mimetype: file.mimetype },
          'INVALID_FILE_TYPE'
        )
      );
    }
    return cb(null, true);
  },
});

export const uploadVideo = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.maxVideoSizeBytes, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_VIDEO_MIME.has(file.mimetype)) {
      return cb(
        badRequest(
          `Unsupported video MIME type '${file.mimetype}'. Allowed: MP4, WebM, MOV, AVI`,
          { mimetype: file.mimetype },
          'INVALID_FILE_TYPE'
        )
      );
    }
    return cb(null, true);
  },
});
