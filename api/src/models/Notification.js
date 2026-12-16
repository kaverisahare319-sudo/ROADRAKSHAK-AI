import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: {
      type: String,
      enum: ['status-change', 'cluster-merge', 'high-urgency', 'repair-verified'],
      required: true,
    },
    message: { type: String, required: true },
    reportId: { type: String, required: true, index: true },
    read: { type: Boolean, default: false },
    createdAt: { type: Date, default: Date.now, index: true },
  },
  { versionKey: false }
);

export const Notification = mongoose.model('Notification', notificationSchema);
