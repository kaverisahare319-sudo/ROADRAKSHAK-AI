import mongoose from 'mongoose';
import { urgencyConfig } from '../config/urgency.config.js';

const statusHistorySchema = new mongoose.Schema(
  {
    reportId: { type: String, required: true, index: true },
    status: { type: String, enum: urgencyConfig.statuses, required: true },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    note: { type: String, trim: true, maxlength: 300, default: '' },
    timestamp: { type: Date, default: Date.now, index: true },
  },
  { versionKey: false }
);

export const StatusHistory = mongoose.model('StatusHistory', statusHistorySchema);
