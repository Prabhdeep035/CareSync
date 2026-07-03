import mongoose from 'mongoose';

const PrescriptionItemSchema = new mongoose.Schema({
  medicineName: { type: String, required: true },
  dosage: { type: String, required: true },
  frequency: { type: String, required: true }, // "daily", "twice_daily", "weekly"
});

const AppointmentSchema = new mongoose.Schema(
  {
    patientId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    doctorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    startTime: { type: Date, required: true },
    endTime: { type: Date, required: true },
    status: {
      type: String,
      required: true,
      enum: ['PENDING', 'CONFIRMED', 'CANCELLED', 'COMPLETED'],
      default: 'PENDING',
    },
    symptoms: { type: String, required: true },
    urgencyLevel: { type: String, enum: ['Low', 'Medium', 'High', null], default: null },
    chiefComplaint: { type: String, default: '' },
    suggestedQuestions: { type: [String], default: [] },
    clinicalNotes: { type: String, default: '' },
    prescription: { type: [PrescriptionItemSchema], default: [] },
    postVisitSummary: { type: String, default: '' },
    googleEventId: { type: String, default: null },
  },
  { timestamps: true }
);

AppointmentSchema.index({ doctorId: 1, startTime: 1, endTime: 1, status: 1 });

export const Appointment = mongoose.models.Appointment || mongoose.model('Appointment', AppointmentSchema);
export default Appointment;
