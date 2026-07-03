import mongoose from 'mongoose';

const MedicationReminderSchema = new mongoose.Schema(
  {
    appointmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment', required: true },
    medicineName: { type: String, required: true },
    dosage: { type: String, required: true },
    frequency: { type: String, required: true }, // "daily", "twice_daily", "weekly"
    lastSentAt: { type: Date, default: null },
    nextSendAt: { type: Date, required: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const MedicationReminder = mongoose.models.MedicationReminder || mongoose.model('MedicationReminder', MedicationReminderSchema);
export default MedicationReminder;
