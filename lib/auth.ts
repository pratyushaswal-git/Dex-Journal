import 'server-only';

import bcrypt from 'bcryptjs';
import { supabaseAdmin } from './supabase-admin';

/**
 * PIN verification and lockout. Node runtime only — bcrypt does not run on the
 * Edge, which is why middleware verifies the signed cookie instead of the PIN.
 */

const FREE_ATTEMPTS = 5;
const BASE_LOCK_MS = 30_000;
const MAX_LOCK_MS = 15 * 60_000;

export type PinResult =
  | { ok: true }
  | { ok: false; reason: 'not_configured' }
  | { ok: false; reason: 'bad_hash' }
  | { ok: false; reason: 'locked'; retryAfterSeconds: number }
  | { ok: false; reason: 'wrong'; attemptsRemaining: number };

type AttemptRow = {
  failed_count: number;
  locked_until: string | null;
};

async function readAttempts(): Promise<AttemptRow> {
  const { data, error } = await supabaseAdmin()
    .from('auth_attempts')
    .select('failed_count, locked_until')
    .eq('id', 1)
    .maybeSingle();

  // Deliberately loud. Defaulting to "no failures" when this table is missing
  // or unreachable would leave the PIN with no lockout at all — 10,000
  // combinations, unlimited guesses, and nothing on screen to say so.
  if (error) {
    throw new Error(`auth_attempts unavailable (run migration 0002): ${error.message}`);
  }

  return data ?? { failed_count: 0, locked_until: null };
}

async function writeAttempts(row: Partial<AttemptRow> & Record<string, unknown>) {
  const { error } = await supabaseAdmin().from('auth_attempts').update(row).eq('id', 1);
  if (error) throw new Error(`could not record attempt: ${error.message}`);
}

/** Doubles per failure past the free allowance, capped at 15 minutes. */
function lockDuration(failedCount: number): number {
  const over = failedCount - FREE_ATTEMPTS;
  return Math.min(BASE_LOCK_MS * 2 ** Math.max(over, 0), MAX_LOCK_MS);
}

/** Every bcrypt hash is `$2<a|b|y>$<cost>$<22-char salt><31-char digest>`. */
const BCRYPT_HASH = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;

export async function verifyPin(pin: string): Promise<PinResult> {
  const hash = process.env.APP_PIN_HASH;
  if (!hash) return { ok: false, reason: 'not_configured' };

  // A malformed hash is a configuration fault, not a wrong PIN, and must not
  // be reported as one — dotenv expands the $ in an unescaped bcrypt hash and
  // silently truncates it, which otherwise presents as "incorrect PIN" forever
  // no matter what you type.
  if (!BCRYPT_HASH.test(hash)) return { ok: false, reason: 'bad_hash' };

  const attempts = await readAttempts();

  if (attempts.locked_until) {
    const remainingMs = new Date(attempts.locked_until).getTime() - Date.now();
    if (remainingMs > 0) {
      return {
        ok: false,
        reason: 'locked',
        retryAfterSeconds: Math.ceil(remainingMs / 1000),
      };
    }
  }

  // bcrypt.compare is deliberately slow, which is most of the rate limiting on
  // a single guess; the lockout handles the rest.
  const matches = await bcrypt.compare(pin, hash);

  if (matches) {
    await writeAttempts({ failed_count: 0, locked_until: null });
    return { ok: true };
  }

  const failedCount = attempts.failed_count + 1;
  const shouldLock = failedCount >= FREE_ATTEMPTS;

  await writeAttempts({
    failed_count: failedCount,
    last_failed_at: new Date().toISOString(),
    locked_until: shouldLock
      ? new Date(Date.now() + lockDuration(failedCount)).toISOString()
      : null,
  });

  if (shouldLock) {
    return {
      ok: false,
      reason: 'locked',
      retryAfterSeconds: Math.ceil(lockDuration(failedCount) / 1000),
    };
  }

  return { ok: false, reason: 'wrong', attemptsRemaining: FREE_ATTEMPTS - failedCount };
}
