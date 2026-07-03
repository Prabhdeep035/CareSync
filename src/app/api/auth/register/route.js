import { NextResponse } from 'next/server';
import dbConnect from '@/lib/db';
import User from '@/models/User';
import DoctorProfile from '@/models/DoctorProfile';
import PatientProfile from '@/models/PatientProfile';
import { hashPassword } from '@/lib/auth';

export async function POST(request) {
  try {
    await dbConnect();
    const body = await request.json();
    const { email, password, role, name, specialization, workingHoursStart, workingHoursEnd, slotDuration, phone } = body;

    if (!email || !password || !role || !name) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    if (!['ADMIN', 'DOCTOR', 'PATIENT'].includes(role)) {
      return NextResponse.json({ error: 'Invalid role' }, { status: 400 });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return NextResponse.json({ error: 'User already exists with this email' }, { status: 400 });
    }

    const passwordHash = await hashPassword(password);

    // Save user
    const newUser = new User({
      email,
      passwordHash,
      role,
      name,
    });
    await newUser.save();

    try {
      if (role === 'DOCTOR') {
        const newDoctor = new DoctorProfile({
          userId: newUser._id,
          specialization: specialization || 'General Physician',
          workingHoursStart: workingHoursStart || '09:00',
          workingHoursEnd: workingHoursEnd || '17:00',
          slotDuration: parseInt(slotDuration || '30'),
          leaveDays: [],
        });
        await newDoctor.save();
      } else if (role === 'PATIENT') {
        const newPatient = new PatientProfile({
          userId: newUser._id,
          phone: phone || '',
        });
        await newPatient.save();
      }
    } catch (profileError) {
      // Fallback clean-up to mimic transactions without requiring replica sets
      await User.findByIdAndDelete(newUser._id);
      throw profileError;
    }

    return NextResponse.json({
      message: 'User registered successfully',
      user: {
        id: newUser._id,
        email: newUser.email,
        role: newUser.role,
        name: newUser.name,
      },
    });
  } catch (error) {
    console.error('Registration error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
