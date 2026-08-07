import { NextResponse } from 'next/server';
import { verifyPin } from '@/lib/auth';
import { SESSION_COOKIE, SESSION_MAX_AGE_SECONDS, signSession } from '@/lib/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** POST — verify the PIN, issue the session cookie. */
export async function POST(request: Request) {
  const secret = process.env.SESSION_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: 'SESSION_SECRET is not set' },
      { status: 500 }
    );
  }

  let pin: unknown;
  try {
    ({ pin } = await request.json());
  } catch {
    return NextResponse.json({ error: 'malformed body' }, { status: 400 });
  }

  if (typeof pin !== 'string' || pin.length === 0) {
    return NextResponse.json({ error: 'pin required' }, { status: 400 });
  }

  const result = await verifyPin(pin);

  if (!result.ok) {
    if (result.reason === 'not_configured') {
      return NextResponse.json(
        { error: 'No PIN is set. Run: npm run set-pin' },
        { status: 503 }
      );
    }

    if (result.reason === 'bad_hash') {
      return NextResponse.json(
        {
          error:
            'APP_PIN_HASH is malformed. Escape the dollar signs in .env.local (\\$2a\\$12\\$…) or re-run: npm run set-pin',
        },
        { status: 503 }
      );
    }

    if (result.reason === 'locked') {
      return NextResponse.json(
        { error: 'locked', retryAfterSeconds: result.retryAfterSeconds },
        { status: 429, headers: { 'retry-after': String(result.retryAfterSeconds) } }
      );
    }

    return NextResponse.json(
      { error: 'wrong', attemptsRemaining: result.attemptsRemaining },
      { status: 401 }
    );
  }

  const response = NextResponse.json({ ok: true });

  response.cookies.set(SESSION_COOKIE, await signSession(secret), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
  });

  return response;
}

/** DELETE — log out. */
export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, '', { path: '/', maxAge: 0 });
  return response;
}
