import mongoose from 'mongoose';

const SlotHoldSchema = new mongoose.Schema(
  {
    appointmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment', required: true, unique: true },
    doctorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    startTime: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

// TTL index to automatically delete expired slot holds from MongoDB after expiry
SlotHoldSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// Compound unique index to prevent two users holding/booking the same slot at the same time!
SlotHoldSchema.index({ doctorId: 1, startTime: 1 }, { unique: true });

export const SlotHold = mongoose.models.SlotHold || mongoose.model('SlotHold', SlotHoldSchema);
export default SlotHold;
