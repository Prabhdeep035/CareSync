import { NextResponse } from 'next/server';
import dbConnect from '@/lib/db';
import User from '@/models/User';
import DoctorProfile from '@/models/DoctorProfile';
import Appointment from '@/models/Appointment';
import { queueEmail } from '@/lib/email';
import { deleteCalendarEvent } from '@/lib/calendar';
import { hashPassword } from '@/lib/auth';

// GET all doctors
export async function GET() {
  try {
    await dbConnect();
    const doctors = await DoctorProfile.find().populate('userId', 'name email');
    return NextResponse.json({ doctors });
  } catch (error) {
    console.error('Error fetching doctors:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST create new doctor
export async function POST(request) {
  try {
    await dbConnect();
    const body = await request.json();
    const { name, email, password, specialization, workingHoursStart, workingHoursEnd, slotDuration } = body;

    if (!name || !email || !password) {
      return NextResponse.json({ error: 'Name, email, and password are required' }, { status: 400 });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return NextResponse.json({ error: 'Email already exists' }, { status: 400 });
    }

    const passwordHash = await hashPassword(password);
    const newUser = new User({
      name,
      email,
      passwordHash,
      role: 'DOCTOR',
    });
    await newUser.save();

    try {
      const newDoctor = new DoctorProfile({
        userId: newUser._id,
        specialization: specialization || 'General Physician',
        workingHoursStart: workingHoursStart || '09:00',
        workingHoursEnd: workingHoursEnd || '17:00',
        slotDuration: parseInt(slotDuration || '30'),
        leaveDays: [],
      });
      await newDoctor.save();
    } catch (profileError) {
      await User.findByIdAndDelete(newUser._id);
      throw profileError;
    }

    return NextResponse.json({ message: 'Doctor created successfully' });
  } catch (error) {
    console.error('Error creating doctor:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// PUT update doctor details / leaves
export async function PUT(request) {
  try {
    await dbConnect();
    const body = await request.json();
    const { doctorId, specialization, workingHoursStart, workingHoursEnd, slotDuration, leaveDays } = body;

    if (!doctorId) {
      return NextResponse.json({ error: 'Doctor ID is required' }, { status: 400 });
    }

    const doctorProfile = await DoctorProfile.findById(doctorId).populate('userId', 'name');
    if (!doctorProfile) {
      return NextResponse.json({ error: 'Doctor profile not found' }, { status: 404 });
    }

    // Save previous leaves to find new leaves that were added
    const oldLeaves = doctorProfile.leaveDays || [];
    const newLeaves = leaveDays || [];

    // Find leaves that were just added
    const addedLeaves = newLeaves.filter((day) => !oldLeaves.includes(day));

    // Update profile
    if (specialization !== undefined) doctorProfile.specialization = specialization;
    if (workingHoursStart !== undefined) doctorProfile.workingHoursStart = workingHoursStart;
    if (workingHoursEnd !== undefined) doctorProfile.workingHoursEnd = workingHoursEnd;
    if (slotDuration !== undefined) doctorProfile.slotDuration = parseInt(slotDuration);
    if (leaveDays !== undefined) doctorProfile.leaveDays = leaveDays;

    await doctorProfile.save();

    // Leave Conflict Resolution
    if (addedLeaves.length > 0) {
      for (const leaveDay of addedLeaves) {
        const startOfDay = new Date(`${leaveDay}T00:00:00Z`);
        const endOfDay = new Date(`${leaveDay}T23:59:59.999Z`);

        // Find active appointments for this doctor on the leave day
        const affectedAppointments = await Appointment.find({
          doctorId: doctorProfile.userId, // Query uses User ID of doctor
          status: { $in: ['PENDING', 'CONFIRMED'] },
          startTime: { $gte: startOfDay, $lte: endOfDay },
        }).populate('patientId', 'name email');

        for (const appointment of affectedAppointments) {
          // Cancel appointment
          appointment.status = 'CANCELLED';
          await appointment.save();

          // Queue cancellation email to patient
          const patientUser = appointment.patientId;
          const htmlContent = `
            <h3>Appointment Cancellation Notice</h3>
            <p>Dear ${patientUser.name},</p>
            <p>We regret to inform you that your appointment with Dr. ${doctorProfile.userId.name} on <b>${leaveDay}</b> at <b>${new Date(appointment.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</b> has been cancelled because the doctor is on leave.</p>
            <p>Please log in to your patient portal to reschedule your appointment for another day.</p>
            <p>We apologize for the inconvenience.</p>
            <p>Best regards,<br>Clinic Team</p>
          `;
          await queueEmail(patientUser.email, `Appointment Cancelled: Dr. ${doctorProfile.userId.name}`, htmlContent);

          // Delete Google Calendar Event if it exists
          if (appointment.googleEventId) {
            await deleteCalendarEvent(doctorProfile._id.toString(), appointment.googleEventId);
          }
        }
      }
    }

    return NextResponse.json({ message: 'Doctor profile and leaves updated successfully' });
  } catch (error) {
    console.error('Error updating doctor:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
