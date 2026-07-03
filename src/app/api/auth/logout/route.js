import { NextResponse } from 'next/server';

export async function POST() {
  const response = NextResponse.json({ message: 'Logout successful' });
  response.cookies.delete('auth_token');
  return response;
}

export async function GET() {
  const response = NextResponse.json({ message: 'Logout successful' });
  response.cookies.delete('auth_token');
  return response;
}
