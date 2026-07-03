import { NextResponse } from 'next/server';

function decodeJwtPayload(token) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const payloadPart = parts[1];
    
    let base64 = payloadPart.replace(/-/g, '+').replace(/_/g, '/');
    while (base64.length % 4) {
      base64 += '=';
    }
    const jsonStr = atob(base64);
    return JSON.parse(jsonStr);
  } catch (error) {
    return null;
  }
}

export function middleware(request) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get('auth_token')?.value;

  if (!token) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Unauthorized. Please log in.' }, { status: 401 });
    }
    return NextResponse.redirect(new URL('/login', request.url));
  }

  const payload = decodeJwtPayload(token);
  if (!payload || !payload.exp || Date.now() >= payload.exp * 1000) {
    const response = pathname.startsWith('/api/')
      ? NextResponse.json({ error: 'Session expired. Please log in again.' }, { status: 401 })
      : NextResponse.redirect(new URL('/login', request.url));
    
    response.cookies.delete('auth_token');
    return response;
  }

  if (pathname.startsWith('/admin') || pathname.startsWith('/api/admin')) {
    if (payload.role !== 'ADMIN') {
      return pathname.startsWith('/api/')
        ? NextResponse.json({ error: 'Access denied. Admins only.' }, { status: 403 })
        : NextResponse.redirect(new URL('/login', request.url));
    }
  }

  if (pathname.startsWith('/doctor') || pathname.startsWith('/api/doctor')) {
    if (payload.role !== 'DOCTOR') {
      return pathname.startsWith('/api/')
        ? NextResponse.json({ error: 'Access denied. Doctors only.' }, { status: 403 })
        : NextResponse.redirect(new URL('/login', request.url));
    }
  }

  if (pathname.startsWith('/patient') || pathname.startsWith('/api/patient')) {
    if (payload.role !== 'PATIENT') {
      return pathname.startsWith('/api/')
        ? NextResponse.json({ error: 'Access denied. Patients only.' }, { status: 403 })
        : NextResponse.redirect(new URL('/login', request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/admin/:path*',
    '/api/admin/:path*',
    '/doctor/:path*',
    '/api/doctor/:path*',
    '/patient/:path*',
    '/api/patient/:path*',
  ],
};
