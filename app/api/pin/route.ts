import { NextResponse } from 'next/server';
import { PIN_PATTERN, setPin, verifyPin } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Change the PIN.
 *
 * Two gates, deliberately: middleware requires a valid session to reach this
 * route at all, and the body must carry the current PIN. The current-PIN check
 * goes through verifyPin so it shares the lockout — without that, a stolen
 * session would turn this endpoint into an unlimited guessing oracle.
 */
export async function POST(request: Request) {
  let body: { current?: unknown; next?: unknown };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'malformed body' }, { status: 400 });
  }

  const { current, next } = body;

  if (typeof current !== 'string' || typeof next !== 'string') {
    return NextResponse.json({ error: 'current and next required' }, { status: 400 });
  }

  if (!PIN_PATTERN.test(next)) {
    return NextResponse.json({ error: 'New PIN must be 4–10 digits' }, { status: 400 });
  }

  const result = await verifyPin(current);

  if (!result.ok) {
    if (result.reason === 'locked') {
      return NextResponse.json(
        { error: 'locked', retryAfterSeconds: result.retryAfterSeconds },
        { status: 429 }
      );
    }
    if (result.reason === 'wrong') {
      return NextResponse.json(
        { error: 'Current PIN is wrong', attemptsRemaining: result.attemptsRemaining },
        { status: 401 }
      );
    }
    return NextResponse.json({ error: result.reason }, { status: 503 });
  }

  await setPin(next);
  return NextResponse.json({ ok: true });
}
