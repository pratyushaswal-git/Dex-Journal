import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE, verifySession } from '@/lib/session';

/**
 * The sync routes reach Supabase with the service role key, which bypasses
 * RLS entirely. They are the one thing here that must never be reachable
 * without a session, so they fail closed: no valid cookie, no request, and a
 * missing SESSION_SECRET denies rather than allows.
 *
 * Page protection lands with the login screen at Build Order step 5 — until
 * /login exists, redirecting pages there would only produce a 404 loop. Pages
 * hold no secrets in the meantime: all trade data lives in IndexedDB on the
 * device, and reaching it needs the device, not the app.
 */

export async function middleware(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const authorised = await verifySession(token, process.env.SESSION_SECRET);

  if (authorised) return NextResponse.next();

  return NextResponse.json(
    { error: 'unauthorised' },
    { status: 401, headers: { 'cache-control': 'no-store' } }
  );
}

export const config = {
  // /api/session is excluded: it is how you get a cookie in the first place.
  matcher: ['/api/trades/:path*', '/api/watchlist/:path*', '/api/sources/:path*'],
};
