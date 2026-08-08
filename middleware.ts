import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE, verifySession } from '@/lib/session';

/**
 * Everything except /login and /api/session requires a session.
 *
 * Fails closed: a missing SESSION_SECRET denies rather than allows. That
 * matters most for the sync routes, which reach Supabase with the service role
 * key and so bypass RLS entirely.
 *
 * Only the signed cookie is checked here — PIN verification needs bcrypt,
 * which does not run on the Edge, so it lives in /api/session on Node.
 */

export async function middleware(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const authorised = await verifySession(token, process.env.SESSION_SECRET);

  if (authorised) return NextResponse.next();

  const { pathname, search } = request.nextUrl;

  // API callers get a status they can act on; a redirect would hand the
  // sync engine an HTML login page and it would fail confusingly.
  if (pathname.startsWith('/api/')) {
    return NextResponse.json(
      { error: 'unauthorised' },
      { status: 401, headers: { 'cache-control': 'no-store' } }
    );
  }

  const login = new URL('/login', request.url);
  if (pathname !== '/') login.searchParams.set('next', pathname + search);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: [
    /*
     * Everything except:
     *   /login          — the way in
     *   /api/session    — how you get a cookie in the first place
     *   _next/*         — build output, no secrets, needed to render /login
     *   sw.js, swe-*    — the service worker. A redirect here is fatal: the
     *                     browser refuses to register a worker that 307s, and
     *                     the PWA fails silently with no error anywhere.
     *   static assets   — icons, manifest, fonts
     *
     * None of these carry data. The boundary that matters is /api/*, which is
     * inside the matcher and where the service role key lives.
     */
    '/((?!login|api/session|_next/static|_next/image|sw\\.js|swe-worker-.*\\.js|favicon\\.ico|icon-|manifest\\.json|.*\\.(?:png|svg|webmanifest)$).*)',
  ],
};
