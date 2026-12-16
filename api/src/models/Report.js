import mongoose from 'mongoose';
import { urgencyConfig } from '../config/urgency.config.js';

const boundingBoxDetectionSchema = new mongoose.Schema(
  {
    class: { type: String, required: true },
    bbox: { type: [Number], required: true },
    confidence: { type: Number, required: true, min: 0, max: 1 },
    areaRatio: { type: Number, default: 0 },
    depthProxy: { type: Number, default: 0 },
    severity: { type: String, enum: ['Low', 'Medium', 'High'], default: 'Low' },
  },
  { _id: false }
);

const detectionSchema = new mongoose.Schema(
  {
    detections: { type: [boundingBoxDetectionSchema], default: [] },
    defectType: {
      type: String,
      enum: urgencyConfig.defectTypes,
      required: true,
    },
    rawDefectType: { type: String },
    severity: {
      type: String,
      enum: ['Low', 'Medium', 'High'],
      required: true,
    },
    confidence: { type: Number, required: true, min: 0, max: 1 },
    breakdown: {
      type: Map,
      of: Number,
      default: {},
    },
    engine: { type: String, enum: ['yolo', 'simulated'], required: true },
    modelVersion: { type: String, required: true },
    inferenceMs: { type: Number, required: true, min: 0 },
    frameTimestamp: { type: Number, default: null },
  },
  { _id: false }
);

const urgencySchema = new mongoose.Schema(
  {
    score: { type: Number, required: true, min: 0, max: 100 },
    breakdown: { type: String, required: true },
    components: {
      base: { type: Number, required: true },
      cluster: { type: Number, required: true },
      daysOpen: { type: Number, required: true },
      rainBonus: { type: Number, required: true },
    },
    rainFlag: { type: Boolean, default: false },
    lastComputedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const repairVerificationSchema = new mongoose.Schema(
  {
    verifiedAt: { type: Date },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    afterImageUrl: { type: String },
    afterThumbnailUrl: { type: String },
    ssimScore: { type: Number, min: 0, max: 1 },
    repaired: { type: Boolean },
    notes: { type: String },
  },
  { _id: false }
);

const reportSchema = new mongoose.Schema(
  {
    reportId: { type: String, required: true, unique: true, index: true },
    imageUrl: { type: String, required: true },
    thumbnailUrl: { type: String, required: true },
    source: {
      type: String,
      enum: urgencyConfig.sources,
      default: 'upload',
    },
    cameraId: { type: String, default: null },
    sessionId: { type: String, default: null },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        required: true,
        default: 'Point',
      },
      coordinates: {
        type: [Number], // [lng, lat]
        required: true,
        validate: {
          validator: (coords) =>
            Array.isArray(coords) &&
            coords.length === 2 &&
            coords[0] >= -180 &&
            coords[0] <= 180 &&
            coords[1] >= -90 &&
            coords[1] <= 90,
          message: 'location.coordinates must be [lng, lat]',
        },
      },
    },
    area: { type: String, trim: true, default: 'Nagpur' },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    trafficFlow: {
      type: String,
      enum: urgencyConfig.trafficFlows,
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    status: {
      type: String,
      enum: urgencyConfig.statuses,
      default: 'Reported',
    },
    clusterId: {
      type: String,
      required: true,
    },
    reportCount: {
      type: Number,
      default: 1,
      min: 1,
    },
    detection: {
      type: detectionSchema,
      required: true,
    },
    urgency: {
      type: urgencySchema,
      required: true,
    },
    hotspotCell: {
      type: String,
      default: null,
    },
    repairVerification: {
      type: repairVerificationSchema,
      default: null,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
    updatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { versionKey: false }
);

reportSchema.index({ location: '2dsphere' });
reportSchema.index({ status: 1 });
reportSchema.index({ 'urgency.score': -1 });
reportSchema.index({ clusterId: 1 });
reportSchema.index({ createdAt: -1 });
reportSchema.index({ hotspotCell: 1 });

export const Report = mongoose.model('Report', reportSchema);
