# CareSync - Healthcare Appointment & Follow-up Manager

CareSync is a full-stack Next.js healthcare application that manages doctor appointments, handles slot holds, prevents double-bookings, integrates with Google Calendar, and uses Google Gemini AI to analyze patient symptoms and create post-visit medical summaries.

---

## 🚀 Quick Start & Setup Guide

This project is built to run immediately with **minimal keys**.

### 1. Prerequisites
Ensure you have **Node.js** (v18+) and **MongoDB** installed on your system.

### 2. Install Dependencies
Clone the project and run the following command in the project root:
```bash
npm install
```

### 3. Configure Environment Variables
Create a file named `.env.local` in the project root and add your Gemini API Key:
```env
# REQUIRED: Google Gemini API Key for AI symptoms/prescriptions summaries
# Get a free key at: https://aistudio.google.com/
GEMINI_API_KEY="your-actual-gemini-api-key"

# OPTIONAL: MongoDB Connection String (Defaults to local database if left blank)
# MONGODB_URI="mongodb+srv://<username>:<password>@cluster.mongodb.net/healthcare"

# OPTIONAL: Real SMTP settings (If blank, emails are logged to console instead)
# SMTP_USER="your-email@gmail.com"
# SMTP_PASS="your-gmail-app-password"

# OPTIONAL: Real Google Calendar OAuth credentials (If blank, calendar actions are mocked in console)
# GOOGLE_CLIENT_ID="your-client-id"
# GOOGLE_CLIENT_SECRET="your-client-secret"
```

### 4. Run the Application
Start the Next.js development server:
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 🛠️ DB Schema (Mongoose Models)

CareSync uses **MongoDB** via **Mongoose**. The database contains the following models:

### 1. User
- `email` (String, Unique)
- `passwordHash` (String)
- `role` (String, enum: `['ADMIN', 'DOCTOR', 'PATIENT']`)
- `name` (String)

### 2. DoctorProfile
- `userId` (ObjectId -> User)
- `specialization` (String)
- `workingHoursStart` (String, e.g. "09:00")
- `workingHoursEnd` (String, e.g. "17:00")
- `slotDuration` (Number, minutes)
- `leaveDays` (Array of YYYY-MM-DD strings)
- `googleAccessToken` / `googleRefreshToken` / `googleTokenExpiry`

### 3. PatientProfile
- `userId` (ObjectId -> User)
- `phone` (String)

### 4. Appointment
- `patientId` (ObjectId -> User)
- `doctorId` (ObjectId -> User)
- `startTime` / `endTime` (Date)
- `status` (String, enum: `['PENDING', 'CONFIRMED', 'CANCELLED', 'COMPLETED']`)
- `symptoms` (String)
- `urgencyLevel` (String, enum: `['Low', 'Medium', 'High']`)
- `chiefComplaint` (String)
- `suggestedQuestions` (Array of Strings)
- `clinicalNotes` (String)
- `prescription` (Array of `{ medicineName, dosage, frequency }`)
- `postVisitSummary` (String)
- `googleEventId` (String)

### 5. SlotHold (Atomic Reservation Locks)
- `appointmentId` (ObjectId -> Appointment)
- `doctorId` (ObjectId -> User)
- `startTime` (Date)
- `expiresAt` (Date, TTL indexed for auto-deletion after 10 minutes)
- *Compound Index*: `{ doctorId: 1, startTime: 1 }` (Unique) to prevent simultaneous booking overlaps.

### 6. MedicationReminder
- `appointmentId` (ObjectId -> Appointment)
- `medicineName` / `dosage` / `frequency` (String)
- `lastSentAt` / `nextSendAt` (Date)
- `isActive` (Boolean)

### 7. EmailQueue
- `to` / `subject` / `body` (String)
- `status` (String, enum: `['PENDING', 'SENT', 'FAILED']`)
- `attempts` (Number)
- `lastError` (String)

---

## 🤖 LLM Prompt Engineering & Quality

Google Gemini API (`gemini-1.5-flash`) is used to generate clinical intelligence and patient summaries.

### 1. Pre-Visit Symptom Analysis Prompt
- **Trigger**: Patient confirms booking.
- **Instruction**:
  ```text
  Analyse these symptoms and return a JSON object with:
  1. "urgencyLevel": either "Low", "Medium", or "High"
  2. "chiefComplaint": a short, professional description of the chief complaint
  3. "suggestedQuestions": an array of exactly three relevant questions for the doctor to ask the patient during their visit
  
  Symptoms: <symptoms>
  ```
- **Error Handling**: Standard failsafe structure (Low/Medium/High, generic complaint and generic doctor questions) is returned if the API key is not configured, quota limits are reached, or JSON parsing fails.

### 2. Post-Visit Patient Summary Prompt
- **Trigger**: Doctor submits clinical notes and prescription.
- **Instruction**:
  ```text
  Convert these clinical notes and prescription details into a patient-friendly summary. 
  The summary should be written in clear, encouraging, layperson-friendly language, and must include:
  1. A simplified explanation of the diagnosis or clinical notes.
  2. A clear medication schedule showing when and how to take each prescribed item.
  3. Practical follow-up steps and instructions on when to seek urgent care.
  
  Clinical Notes: <clinicalNotes>
  Prescription: <prescriptionText>
  ```

---

## 📅 Google Calendar OAuth 2.0 Integration Setup

If you want to sync real appointments to Google Calendar, follow these steps:

1. **Create Google Cloud Project**: Go to [Google Cloud Console](https://console.cloud.google.com/).
2. **Enable APIs**: Navigate to **APIs & Services** and enable the **Google Calendar API**.
3. **Configure Consent Screen**:
   - Create an External OAuth Consent Screen.
   - Add scope: `.../auth/calendar` (Google Calendar API read/write scope).
   - Add your Gmail account as a Test User.
4. **Create Credentials**:
   - Go to **Credentials** -> **Create Credentials** -> **OAuth Client ID**.
   - Application type: **Web application**.
   - Authorized redirect URIs: `http://localhost:3000/api/auth/google/callback`
5. **Update Keys**: Copy the **Client ID** and **Client Secret** and add them to your `.env.local` file.
6. **Sync Flow**: Log in as a Doctor, go to the dashboard sidebar, and click **Connect Calendar**. Follow Google consent prompts.

---

## 📡 API Endpoints Documentation

### Auth
- `POST /api/auth/register` - Create User profile (patient/doctor).
- `POST /api/auth/login` - Validate credentials, sign JWT and set cookie.
- `POST /api/auth/logout` - Clear cookie.
- `GET /api/auth/me` - Fetch authenticated user details.
- `GET /api/auth/google` - Redirect Doctor to Google OAuth Consent screen.
- `GET /api/auth/google/callback` - Receive authorization code from Google redirect callback and store tokens.

### Admin
- `GET /api/admin/doctors` - List all doctors.
- `POST /api/admin/doctors` - Admin creates new doctor account.
- `PUT /api/admin/doctors` - Update doctor profile details and leave schedules (triggers conflict cancellations).

### Patient
- `GET /api/patient/doctors` - Find doctors and calculate available slot times (checks working hours, existing appointments, and doctor leaves).
- `GET /api/patient/appointments` - Fetch history and medication reminders.
- `POST /api/patient/appointments` - Place slot hold (`confirm: false`) or finalize booking (`confirm: true` - triggers Gemini AI & email queue).

### Doctor
- `GET /api/doctor/appointments` - List scheduled consultations.
- `POST /api/doctor/appointments` - Submit post-visit notes and prescriptions (triggers post-visit summaries and reminder timelines).

### Background Jobs (Cron)
- `GET /api/cron/notifications` - Background service runner (sweeps medication alerts and retry failed emails).
