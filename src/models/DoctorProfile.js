import mongoose from 'mongoose';

const DoctorProfileSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    specialization: { type: String, required: true, default: 'General Physician' },
    workingHoursStart: { type: String, required: true, default: '09:00' },
    workingHoursEnd: { type: String, required: true, default: '17:00' },
    slotDuration: { type: Number, required: true, default: 30 }, // in minutes
    leaveDays: { type: [String], default: [] }, // Array of YYYY-MM-DD strings
    googleAccessToken: { type: String, default: null },
    googleRefreshToken: { type: String, default: null },
    googleTokenExpiry: { type: Date, default: null },
  },
  { timestamps: true }
);

export const DoctorProfile = mongoose.models.DoctorProfile || mongoose.model('DoctorProfile', DoctorProfileSchema);
export default DoctorProfile;
