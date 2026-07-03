import { google } from 'googleapis';
import DoctorProfile from '@/models/DoctorProfile';
import dbConnect from './db';

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || '';
const GOOGLE_REDIRECT_URI = process.env.GOOGLE_REDIRECT_URI || '';

export function getOAuth2Client() {
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET || !GOOGLE_REDIRECT_URI) {
    return null;
  }
  return new google.auth.OAuth2(GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI);
}

export function getAuthUrl(doctorId) {
  const oauth2Client = getOAuth2Client();
  if (!oauth2Client) return null;

  return oauth2Client.generateAuthUrl({
    access_type: 'offline',
    scope: ['https://www.googleapis.com/auth/calendar'],
    state: doctorId,
    prompt: 'consent',
  });
}

export async function getAuthenticatedClient(doctorId) {
  const oauth2Client = getOAuth2Client();
  if (!oauth2Client) {
    return null;
  }

  await dbConnect();
  const doctor = await DoctorProfile.findOne({ _id: doctorId });

  if (!doctor || !doctor.googleAccessToken || !doctor.googleRefreshToken) {
    return null;
  }

  oauth2Client.setCredentials({
    access_token: doctor.googleAccessToken,
    refresh_token: doctor.googleRefreshToken,
    expiry_date: doctor.googleTokenExpiry ? doctor.googleTokenExpiry.getTime() : undefined,
  });

  oauth2Client.on('tokens', async (tokens) => {
    try {
      const updatedData = {};
      if (tokens.access_token) updatedData.googleAccessToken = tokens.access_token;
      if (tokens.refresh_token) updatedData.googleRefreshToken = tokens.refresh_token;
      if (tokens.expiry_date) updatedData.googleTokenExpiry = new Date(tokens.expiry_date);

      if (Object.keys(updatedData).length > 0) {
        await DoctorProfile.findOneAndUpdate({ _id: doctorId }, updatedData);
        console.log(`Saved automatically refreshed tokens for doctor ID ${doctorId}`);
      }
    } catch (err) {
      console.error('Failed to save refreshed calendar tokens:', err);
    }
  });

  return oauth2Client;
}

export async function createCalendarEvent(
  doctorId,
  patientName,
  patientEmail,
  startTime,
  endTime,
  symptoms
) {
  try {
    const auth = await getAuthenticatedClient(doctorId);
    if (!auth) {
      console.warn(`[Google Calendar Mock] Doctor ${doctorId} has no calendar connected. Skipping.`);
      return `mock-event-id-${Date.now()}`;
    }

    const calendar = google.calendar({ version: 'v3', auth });
    const response = await calendar.events.insert({
      calendarId: 'primary',
      sendUpdates: 'all',
      requestBody: {
        summary: `Clinic Appointment: ${patientName}`,
        description: `Patient Symptoms: ${symptoms}\nUrgency: Analyzed by AI.`,
        start: {
          dateTime: new Date(startTime).toISOString(),
        },
        end: {
          dateTime: new Date(endTime).toISOString(),
        },
        attendees: [
          { email: patientEmail, displayName: patientName },
        ],
        reminders: {
          useDefault: false,
          overrides: [
            { method: 'email', minutes: 24 * 60 },
            { method: 'popup', minutes: 30 },
          ],
        },
      },
    });

    return response.data.id || null;
  } catch (error) {
    console.error('Error creating Google Calendar event:', error);
    return null;
  }
}

export async function updateCalendarEvent(doctorId, eventId, startTime, endTime) {
  try {
    const auth = await getAuthenticatedClient(doctorId);
    if (!auth) {
      console.warn(`[Google Calendar Mock] Rescheduling mock event ${eventId}`);
      return true;
    }

    const calendar = google.calendar({ version: 'v3', auth });

    const existing = await calendar.events.get({
      calendarId: 'primary',
      eventId,
    });

    await calendar.events.update({
      calendarId: 'primary',
      eventId,
      sendUpdates: 'all',
      requestBody: {
        ...existing.data,
        start: {
          dateTime: new Date(startTime).toISOString(),
        },
        end: {
          dateTime: new Date(endTime).toISOString(),
        },
      },
    });

    return true;
  } catch (error) {
    console.error('Error updating Google Calendar event:', error);
    return false;
  }
}

export async function deleteCalendarEvent(doctorId, eventId) {
  try {
    const auth = await getAuthenticatedClient(doctorId);
    if (!auth) {
      console.warn(`[Google Calendar Mock] Deleting mock event ${eventId}`);
      return true;
    }

    const calendar = google.calendar({ version: 'v3', auth });
    await calendar.events.delete({
      calendarId: 'primary',
      eventId,
      sendUpdates: 'all',
    });

    return true;
  } catch (error) {
    console.error('Error deleting Google Calendar event:', error);
    return false;
  }
}
