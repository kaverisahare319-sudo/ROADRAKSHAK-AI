import mongoose from 'mongoose';

const mediaAssetSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, index: true }, // e.g. originals/<uuid>.jpg
    contentType: { type: String, required: true },
    data: { type: Buffer, required: true },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

export const MediaAsset = mongoose.model('MediaAsset', mediaAssetSchema);
