import { NextResponse } from 'next/server';
import dbConnect from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import Appointment from '@/models/Appointment';
import MedicationReminder from '@/models/MedicationReminder';
import User from '@/models/User';
import DoctorProfile from '@/models/DoctorProfile';
import { generatePostVisitSummary } from '@/lib/gemini';
import { queueEmail } from '@/lib/email';

// GET doctor's appointments
export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== 'DOCTOR') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    await dbConnect();
    // Retrieve doctor profile to ensure they exist
    const doctorProfile = await DoctorProfile.findOne({ userId: user._id });
    if (!doctorProfile) {
      return NextResponse.json({ error: 'Doctor profile not found' }, { status: 404 });
    }

    const appointments = await Appointment.find({ doctorId: user._id })
      .populate('patientId', 'name email')
      .sort({ startTime: 1 });

    return NextResponse.json({ appointments, doctorProfile });
  } catch (error) {
    console.error('Error fetching doctor appointments:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST submit post-visit notes & prescription
export async function POST(request) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== 'DOCTOR') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    await dbConnect();
    const body = await request.json();
    const { appointmentId, clinicalNotes, prescription } = body; // prescription is array of { medicineName, dosage, frequency }

    if (!appointmentId || !clinicalNotes) {
      return NextResponse.json({ error: 'Appointment ID and clinical notes are required' }, { status: 400 });
    }

    const appointment = await Appointment.findById(appointmentId).populate('patientId', 'name email');
    if (!appointment) {
      return NextResponse.json({ error: 'Appointment not found' }, { status: 404 });
    }

    if (appointment.doctorId.toString() !== user._id.toString()) {
      return NextResponse.json({ error: 'Forbidden. You are not the assigned doctor.' }, { status: 403 });
    }

    // 1. Save notes, prescription, and mark completed
    appointment.clinicalNotes = clinicalNotes;
    appointment.prescription = prescription || [];
    appointment.status = 'COMPLETED';

    // 2. Call Gemini AI to convert clinical notes into a patient-friendly summary
    console.log('Generating AI Post-visit patient summary...');
    const prescriptionText = (prescription || [])
      .map((med) => `${med.medicineName} (${med.dosage}) - Frequency: ${med.frequency}`)
      .join(', ');

    const postVisitSummary = await generatePostVisitSummary(clinicalNotes, prescriptionText);
    appointment.postVisitSummary = postVisitSummary;
    await appointment.save();

    // 3. Setup Medication Reminders
    if (prescription && prescription.length > 0) {
      // Deactivate any existing reminders for this appointment first
      await MedicationReminder.updateMany({ appointmentId }, { isActive: false });

      const now = new Date();
      for (const med of prescription) {
        // Calculate next reminder time based on frequency
        let nextSendAt = new Date(now);
        if (med.frequency === 'daily') {
          nextSendAt.setHours(nextSendAt.getHours() + 24);
        } else if (med.frequency === 'twice_daily') {
          nextSendAt.setHours(nextSendAt.getHours() + 12);
        } else if (med.frequency === 'weekly') {
          nextSendAt.setDate(nextSendAt.getDate() + 7);
        } else {
          nextSendAt.setHours(nextSendAt.getHours() + 24); // default daily
        }

        const reminder = new MedicationReminder({
          appointmentId: appointment._id,
          medicineName: med.medicineName,
          dosage: med.dosage,
          frequency: med.frequency,
          nextSendAt,
          isActive: true,
        });
        await reminder.save();
      }
    }

    // 4. Send email notification to patient with the AI summary
    const patientUser = appointment.patientId;
    const htmlEmail = `
      <h3>Your Post-Visit Summary & Medical Report</h3>
      <p>Dear ${patientUser.name},</p>
      <p>Thank you for visiting Dr. ${user.name} today. Below is your personalized post-visit summary prepared with help from our AI clinical assistant:</p>
      
      <div style="background-color: #f7f9fc; padding: 15px; border-left: 4px solid #1a73e8; border-radius: 4px; margin-bottom: 20px;">
        <p style="white-space: pre-line;">${postVisitSummary}</p>
      </div>

      <h4>Prescribed Medications:</h4>
      <ul>
        ${(prescription || [])
          .map((med) => `<li><b>${med.medicineName}</b> (${med.dosage}) - ${med.frequency.replace('_', ' ')}</li>`)
          .join('')}
      </ul>

      <p>Please follow your medication schedule closely. You will receive active email reminders when it is time to take your dose.</p>
      <p>Best regards,<br>Clinic Team</p>
    `;

    await queueEmail(patientUser.email, `Post-Visit Summary: Dr. ${user.name}`, htmlEmail);

    return NextResponse.json({
      message: 'Post-visit notes and prescription submitted successfully',
      appointment,
    });
  } catch (error) {
    console.error('Error submitting doctor notes:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
