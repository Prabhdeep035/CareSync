import { NextResponse } from 'next/server';
import dbConnect from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import Appointment from '@/models/Appointment';
import SlotHold from '@/models/SlotHold';
import DoctorProfile from '@/models/DoctorProfile';
import User from '@/models/User';
import { generatePreVisitSummary } from '@/lib/gemini';
import { queueEmail } from '@/lib/email';
import { createCalendarEvent } from '@/lib/calendar';

// GET patient's appointments
export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== 'PATIENT') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    await dbConnect();
    const appointments = await Appointment.find({ patientId: user._id })
      .populate('doctorId', 'name email')
      .sort({ startTime: -1 });

    // Populate doctor specialization
    const apptsWithDetails = await Promise.all(
      appointments.map(async (appt) => {
        const docProfile = await DoctorProfile.findOne({ userId: appt.doctorId._id });
        return {
          ...appt.toObject(),
          doctorDetails: {
            name: appt.doctorId.name,
            email: appt.doctorId.email,
            specialization: docProfile ? docProfile.specialization : 'General Physician',
          },
        };
      })
    );

    return NextResponse.json({ appointments: apptsWithDetails });
  } catch (error) {
    console.error('Error fetching patient appointments:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST create slot hold or confirm booking
export async function POST(request) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== 'PATIENT') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    await dbConnect();
    const body = await request.json();
    const { doctorId, startTime, endTime, symptoms, confirm, appointmentId } = body;

    // Confirm booking phase
    if (confirm) {
      if (!appointmentId) {
        return NextResponse.json({ error: 'Appointment ID is required to confirm booking' }, { status: 400 });
      }

      const appointment = await Appointment.findById(appointmentId).populate('patientId', 'name email');
      if (!appointment) {
        return NextResponse.json({ error: 'Appointment not found' }, { status: 404 });
      }

      // Check if slot hold still exists
      const hold = await SlotHold.findOne({ appointmentId });
      if (!hold) {
        return NextResponse.json({ error: 'Slot reservation hold has expired. Please select another slot.' }, { status: 410 });
      }

      // 1. Update appointment details
      appointment.status = 'CONFIRMED';
      appointment.symptoms = symptoms || appointment.symptoms;

      // 2. Call Gemini AI for pre-visit summary (failsafe)
      console.log('Generating AI Pre-visit summary for symptoms...');
      const aiSummary = await generatePreVisitSummary(symptoms);
      appointment.urgencyLevel = aiSummary.urgencyLevel;
      appointment.chiefComplaint = aiSummary.chiefComplaint;
      appointment.suggestedQuestions = aiSummary.suggestedQuestions;

      await appointment.save();

      // 3. Delete SlotHold
      await SlotHold.findByIdAndDelete(hold._id);

      // 4. Retrieve Doctor Details & Profile
      const doctorUser = await User.findById(appointment.doctorId);
      const doctorProfile = await DoctorProfile.findOne({ userId: appointment.doctorId });

      // 5. Create Google Calendar Event
      if (doctorUser && doctorProfile) {
        const eventId = await createCalendarEvent(
          doctorProfile._id.toString(),
          user.name,
          user.email,
          appointment.startTime,
          appointment.endTime,
          symptoms
        );
        if (eventId) {
          appointment.googleEventId = eventId;
          await appointment.save();
        }

        // 6. Queue Email Notifications (Reliable Delivery Queue)
        const dateStr = new Date(appointment.startTime).toLocaleDateString();
        const timeStr = new Date(appointment.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

        const patientEmailHtml = `
          <h3>Booking Confirmation</h3>
          <p>Dear ${user.name},</p>
          <p>Your appointment with Dr. ${doctorUser.name} has been successfully confirmed!</p>
          <p><b>Date:</b> ${dateStr}</p>
          <p><b>Time:</b> ${timeStr}</p>
          <p><b>Symptom Summary (AI Analyzed):</b> ${aiSummary.chiefComplaint}</p>
          <p><b>AI Urgency Level:</b> ${aiSummary.urgencyLevel}</p>
          <br>
          <p>Please log in to your patient portal for more details.</p>
        `;
        await queueEmail(user.email, `Appointment Confirmed: Dr. ${doctorUser.name}`, patientEmailHtml);

        const doctorEmailHtml = `
          <h3>New Appointment Booked</h3>
          <p>Dear Dr. ${doctorUser.name},</p>
          <p>A new appointment has been scheduled with you.</p>
          <p><b>Patient Name:</b> ${user.name}</p>
          <p><b>Date:</b> ${dateStr}</p>
          <p><b>Time:</b> ${timeStr}</p>
          <p><b>Patient Symptoms:</b> ${symptoms}</p>
          <p><b>AI Urgency Assessment:</b> ${aiSummary.urgencyLevel}</p>
          <p><b>AI Chief Complaint:</b> ${aiSummary.chiefComplaint}</p>
        `;
        await queueEmail(doctorUser.email, `New Appointment: ${user.name}`, doctorEmailHtml);
      }

      return NextResponse.json({
        message: 'Booking confirmed successfully',
        appointment,
      });
    }

    // Hold slot phase
    if (!doctorId || !startTime || !endTime || !symptoms) {
      return NextResponse.json({ error: 'Doctor, start time, end time, and symptoms are required to hold a slot' }, { status: 400 });
    }

    const start = new Date(startTime);
    const end = new Date(endTime);

    // Overlap Check (double-booking prevention)
    const overlap = await Appointment.findOne({
      doctorId,
      status: { $in: ['PENDING', 'CONFIRMED'] },
      startTime: { $lt: end },
      endTime: { $gt: start },
    });

    if (overlap) {
      return NextResponse.json({ error: 'This slot is already booked. Please choose another time.' }, { status: 400 });
    }

    // Create PENDING appointment
    const newAppointment = new Appointment({
      patientId: user._id,
      doctorId,
      startTime: start,
      endTime: end,
      symptoms,
      status: 'PENDING',
    });
    await newAppointment.save();

    try {
      // Create Slot Hold (10-minute expiry)
      const slotHold = new SlotHold({
        appointmentId: newAppointment._id,
        doctorId,
        startTime: start,
        expiresAt: new Date(Date.now() + 10 * 60000), // 10 minutes from now
      });
      await slotHold.save();
    } catch (holdError) {
      // Catch MongoDB 11000 duplicate key error for (doctorId, startTime) compound unique index
      await Appointment.findByIdAndDelete(newAppointment._id);
      return NextResponse.json({
        error: 'This slot was just selected by another patient. Please choose a different slot.',
      }, { status: 409 });
    }

    return NextResponse.json({
      message: 'Slot held successfully for 10 minutes',
      appointmentId: newAppointment._id,
    });
  } catch (error) {
    console.error('Error booking/holding appointment:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
