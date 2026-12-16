import mongoose from 'mongoose';

const cameraSessionSchema = new mongoose.Schema(
  {
    sessionId: { type: String, required: true, unique: true, index: true },
    cameraId: { type: String, required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    startedAt: { type: Date, default: Date.now },
    endedAt: { type: Date, default: null },
    framesProcessed: { type: Number, default: 0, min: 0 },
    framesDropped: { type: Number, default: 0, min: 0 },
    detectionsCount: { type: Number, default: 0, min: 0 },
    lastFrameTimestamp: { type: Number, default: 0 },
  },
  { versionKey: false }
);

export const CameraSession = mongoose.model('CameraSession', cameraSessionSchema);
