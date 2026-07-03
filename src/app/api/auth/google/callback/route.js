import { NextResponse } from 'next/server';
import { getOAuth2Client } from '@/lib/calendar';
import DoctorProfile from '@/models/DoctorProfile';
import dbConnect from '@/lib/db';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const code = searchParams.get('code');
    const doctorId = searchParams.get('state');

    if (!code || !doctorId) {
      return NextResponse.redirect(new URL('/doctor?calendar_sync=error', request.url));
    }

    const oauth2Client = getOAuth2Client();
    if (!oauth2Client) {
      console.error('Google Calendar credentials not configured during callback processing');
      return NextResponse.redirect(new URL('/doctor?calendar_sync=error', request.url));
    }

    const { tokens } = await oauth2Client.getToken(code);
    oauth2Client.setCredentials(tokens);

    await dbConnect();
    const updatedData = {
      googleAccessToken: tokens.access_token,
      googleTokenExpiry: tokens.expiry_date ? new Date(tokens.expiry_date) : null,
    };

    if (tokens.refresh_token) {
      updatedData.googleRefreshToken = tokens.refresh_token;
    }

    await DoctorProfile.findByIdAndUpdate(doctorId, updatedData);

    return NextResponse.redirect(new URL('/doctor?calendar_sync=success', request.url));
  } catch (error) {
    console.error('Error handling Google OAuth callback:', error);
    return NextResponse.redirect(new URL('/doctor?calendar_sync=error', request.url));
  }
}
