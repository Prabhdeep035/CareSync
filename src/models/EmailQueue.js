import mongoose from 'mongoose';

const EmailQueueSchema = new mongoose.Schema(
  {
    to: { type: String, required: true },
    subject: { type: String, required: true },
    body: { type: String, required: true }, // HTML format
    status: { type: String, required: true, enum: ['PENDING', 'SENT', 'FAILED'], default: 'PENDING' },
    attempts: { type: Number, default: 0 },
    lastError: { type: String, default: null },
  },
  { timestamps: true }
);

export const EmailQueue = mongoose.models.EmailQueue || mongoose.model('EmailQueue', EmailQueueSchema);
export default EmailQueue;
