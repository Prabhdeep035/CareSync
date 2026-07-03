import { NextResponse } from 'next/server';
import dbConnect from '@/lib/db';
import MedicationReminder from '@/models/MedicationReminder';
import Appointment from '@/models/Appointment';
import User from '@/models/User';
import { processEmailQueue, queueEmail } from '@/lib/email';

export async function GET(request) {
  try {
    await dbConnect();
    console.log('[Cron] Running notification background service...');

    // 1. Process medication reminders
    const now = new Date();
    const activeReminders = await MedicationReminder.find({
      isActive: true,
      nextSendAt: { $lte: now },
    }).populate({
      path: 'appointmentId',
      populate: [
        { path: 'patientId', select: 'name email' },
        { path: 'doctorId', select: 'name' }
      ]
    });

    let remindersTriggered = 0;

    for (const reminder of activeReminders) {
      const appt = reminder.appointmentId;
      if (!appt || !appt.patientId || !appt.doctorId) continue;

      const patient = appt.patientId;
      const doctor = appt.doctorId;

      // Queue reminder email
      const htmlBody = `
        <h3>Medication Reminder</h3>
        <p>Dear ${patient.name},</p>
        <p>This is a reminder to take your prescribed medication:</p>
        <div style="background-color: #f7f9fc; padding: 15px; border-left: 4px solid #34a853; border-radius: 4px; font-size: 16px; margin: 15px 0;">
          <b>Medicine:</b> ${reminder.medicineName}<br>
          <b>Dosage:</b> ${reminder.dosage}<br>
          <b>Prescribed by:</b> Dr. ${doctor.name}
        </div>
        <p>Please take it as instructed. Stay healthy!</p>
        <p>Best regards,<br>Clinic Team</p>
      `;

      await queueEmail(patient.email, `Time to take your medication: ${reminder.medicineName}`, htmlBody);

      // Calculate next time
      const nextSend = new Date(now);
      if (reminder.frequency === 'daily') {
        nextSend.setHours(nextSend.getHours() + 24);
      } else if (reminder.frequency === 'twice_daily') {
        nextSend.setHours(nextSend.getHours() + 12);
      } else if (reminder.frequency === 'weekly') {
        nextSend.setDate(nextSend.getDate() + 7);
      } else {
        // default daily
        nextSend.setHours(nextSend.getHours() + 24);
      }

      reminder.lastSentAt = now;
      reminder.nextSendAt = nextSend;
      await reminder.save();

      remindersTriggered++;
    }

    // 2. Process email queue (sends any pending/failed emails)
    console.log('[Cron] Processing email queue...');
    const queueResults = await processEmailQueue();

    return NextResponse.json({
      message: 'Cron job run successfully',
      remindersTriggered,
      emailsSent: queueResults.sent,
      emailsFailed: queueResults.failed,
    });
  } catch (error) {
    console.error('Error running cron job:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
