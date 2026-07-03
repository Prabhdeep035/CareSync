import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getAuthUrl } from '@/lib/calendar';
import prisma from '@/lib/db';
import DoctorProfile from '@/models/DoctorProfile';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== 'DOCTOR') {
      return NextResponse.json({ error: 'Unauthorized. Only doctors can sync calendars.' }, { status: 401 });
    }

    const doctorProfile = await DoctorProfile.findOne({ userId: user._id });
    if (!doctorProfile) {
      return NextResponse.json({ error: 'Doctor profile not found' }, { status: 404 });
    }

    const url = getAuthUrl(doctorProfile._id.toString());
    if (!url) {
      return NextResponse.json({
        error: 'Google Calendar API credentials are not configured on the server.',
      }, { status: 500 });
    }

    return NextResponse.redirect(url);
  } catch (error) {
    console.error('Error starting Google OAuth:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
