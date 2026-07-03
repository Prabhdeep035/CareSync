import { NextResponse } from 'next/server';
import dbConnect from '@/lib/db';
import User from '@/models/User';
import DoctorProfile from '@/models/DoctorProfile';
import Appointment from '@/models/Appointment';
import SlotHold from '@/models/SlotHold';

// GET all doctors (with optional specialization search) or get available slots
export async function GET(request) {
  try {
    await dbConnect();
    const { searchParams } = new URL(request.url);
    const specialization = searchParams.get('specialization');
    const doctorId = searchParams.get('doctorId'); // Doctor's User ID
    const date = searchParams.get('date'); // YYYY-MM-DD

    // If doctorId and date are provided, calculate available slots for that day
    if (doctorId && date) {
      const doctorProfile = await DoctorProfile.findOne({ userId: doctorId }).populate('userId', 'name');
      if (!doctorProfile) {
        return NextResponse.json({ error: 'Doctor not found' }, { status: 404 });
      }

      // Check if doctor is on leave on this date
      if (doctorProfile.leaveDays.includes(date)) {
        return NextResponse.json({ slots: [] });
      }

      // Calculate working hours boundaries
      const [startHour, startMin] = doctorProfile.workingHoursStart.split(':').map(Number);
      const [endHour, endMin] = doctorProfile.workingHoursEnd.split(':').map(Number);

      const slotDuration = doctorProfile.slotDuration; // in minutes

      // Generate base times for slots
      const slots = [];
      const currentDateStr = `${date}T`;

      let currentSlotTime = new Date(`${date}T${doctorProfile.workingHoursStart}:00Z`);
      const endWorkingTime = new Date(`${date}T${doctorProfile.workingHoursEnd}:00Z`);

      // Don't generate slots in the past
      const now = new Date();

      while (currentSlotTime < endWorkingTime) {
        const slotEnd = new Date(currentSlotTime.getTime() + slotDuration * 60000);
        
        // Only include if it fits in working hours and is in the future
        if (slotEnd <= endWorkingTime && currentSlotTime > now) {
          slots.push({
            startTime: new Date(currentSlotTime),
            endTime: slotEnd,
          });
        }
        currentSlotTime = slotEnd;
      }

      // Fetch all booked or pending appointments on this day
      const startOfDay = new Date(`${date}T00:00:00Z`);
      const endOfDay = new Date(`${date}T23:59:59.999Z`);

      const bookedAppointments = await Appointment.find({
        doctorId,
        status: { $in: ['PENDING', 'CONFIRMED'] },
        startTime: { $gte: startOfDay, $lte: endOfDay },
      });

      // Filter out slots that overlap with active bookings
      const availableSlots = slots.filter((slot) => {
        const slotStart = slot.startTime.getTime();
        const slotEnd = slot.endTime.getTime();

        const isOverlapped = bookedAppointments.some((appt) => {
          const apptStart = new Date(appt.startTime).getTime();
          const apptEnd = new Date(appt.endTime).getTime();
          
          // Overlap formula: slotStart < apptEnd AND slotEnd > apptStart
          return slotStart < apptEnd && slotEnd > apptStart;
        });

        return !isOverlapped;
      });

      return NextResponse.json({ slots: availableSlots });
    }

    // Otherwise, return list of doctors
    const query = {};
    if (specialization) {
      query.specialization = { $regex: specialization, $options: 'i' };
    }

    const doctors = await DoctorProfile.find(query).populate('userId', 'name email');
    return NextResponse.json({ doctors });
  } catch (error) {
    console.error('Error fetching patient doctor services:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
