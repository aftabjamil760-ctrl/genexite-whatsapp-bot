// Password protection for the admin panel (browser login box).
import { NextResponse } from 'next/server';

export function proxy(request) {
  const password = process.env.ADMIN_PASSWORD;
  const header = request.headers.get('authorization') || '';
  if (password && header.startsWith('Basic ')) {
    try {
      const decoded = atob(header.slice(6));
      if (decoded.slice(decoded.indexOf(':') + 1) === password) return NextResponse.next();
    } catch {}
  }
  return new NextResponse('Login required', { status: 401, headers: { 'WWW-Authenticate': 'Basic realm="Genexite Bot"' } });
}

export const config = { matcher: ['/admin/:path*', '/api/admin/:path*'] };
