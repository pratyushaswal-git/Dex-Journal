'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import clsx from 'clsx';

const PIN_LENGTH = 4;
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

/**
 * Read at submit time rather than through useSearchParams, which forces a
 * Suspense bailout and drops this page out of static prerendering — the cold
 * launch budget can't afford that on the one screen that gates every other.
 * Relative paths only: an absolute URL here would be an open redirect.
 */
function redirectTarget(): string {
  const next = new URLSearchParams(window.location.search).get('next');
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/';
}

type Status =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'wrong'; attemptsRemaining: number }
  | { kind: 'locked'; retryAfterSeconds: number }
  | { kind: 'error'; message: string };

export default function LoginPage() {
  const router = useRouter();
  const [pin, setPin] = useState('');
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [pressed, setPressed] = useState<string | null>(null);

  const locked = status.kind === 'locked';
  const checking = status.kind === 'checking';
  const busy = locked || checking;

  const submit = useCallback(
    async (value: string) => {
      setStatus({ kind: 'checking' });

      try {
        const response = await fetch('/api/session', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ pin: value }),
        });

        if (response.ok) {
          router.replace(redirectTarget());
          return;
        }

        const body = await response.json().catch(() => ({}));

        if (response.status === 429) {
          setStatus({ kind: 'locked', retryAfterSeconds: body.retryAfterSeconds ?? 30 });
        } else if (response.status === 401) {
          setStatus({ kind: 'wrong', attemptsRemaining: body.attemptsRemaining ?? 0 });
        } else {
          setStatus({ kind: 'error', message: body.error ?? 'Something went wrong' });
        }

        setPin('');
      } catch {
        setStatus({ kind: 'error', message: 'No connection' });
        setPin('');
      }
    },
    [router]
  );

  const press = useCallback(
    (digit: string) => {
      if (busy) return;
      setPin((current) => {
        if (current.length >= PIN_LENGTH) return current;
        const next = current + digit;
        if (next.length === PIN_LENGTH) void submit(next);
        return next;
      });
    },
    [busy, submit]
  );

  const backspace = useCallback(() => {
    setStatus({ kind: 'idle' });
    setPin((current) => current.slice(0, -1));
  }, []);

  // A hardware keyboard should work too — this is the first screen on desktop.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (/^[0-9]$/.test(event.key)) press(event.key);
      else if (event.key === 'Backspace') backspace();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [press, backspace]);

  // Count the lockout down rather than leaving a dead pad with no explanation.
  useEffect(() => {
    if (!locked) return;
    const timer = setInterval(() => {
      setStatus((current) => {
        if (current.kind !== 'locked') return current;
        const remaining = current.retryAfterSeconds - 1;
        return remaining <= 0
          ? { kind: 'idle' }
          : { kind: 'locked', retryAfterSeconds: remaining };
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [locked]);

  return (
    <main className="flex min-h-[100dvh] flex-col bg-page pt-[var(--safe-top)]">
      <div className="flex flex-1 flex-col items-center justify-center gap-[26px] md:gap-[34px]">
        <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-faint">
          DEX Journal
        </span>

        <div className="flex gap-4 md:gap-[18px]" role="status" aria-label={`${pin.length} of ${PIN_LENGTH} digits entered`}>
          {Array.from({ length: PIN_LENGTH }).map((_, index) => (
            <span
              key={index}
              className={clsx(
                'rounded-full transition-opacity',
                'h-[11px] w-[11px] md:h-3 md:w-3',
                index < pin.length
                  ? 'bg-cta-bg'
                  : index === pin.length && !checking
                    ? 'bg-edge'
                    : 'bg-hairline',
                // A four-digit PIN submits itself, so without this the tap
                // that completes it produces no visible response at all.
                checking && 'animate-pulse'
              )}
            />
          ))}
        </div>

        <p
          aria-live="polite"
          className={clsx(
            'h-4 font-mono text-[11px]',
            status.kind === 'locked' || status.kind === 'error' ? 'text-warn' : 'text-faint'
          )}
        >
          {checking && 'checking…'}
          {status.kind === 'wrong' &&
            `wrong PIN · ${status.attemptsRemaining} ${status.attemptsRemaining === 1 ? 'try' : 'tries'} left`}
          {status.kind === 'locked' && `locked · ${status.retryAfterSeconds}s`}
          {status.kind === 'error' && status.message}
        </p>
      </div>

      {/* Desktop centres a fixed 3 × 84px pad rather than stretching it. */}
      {/*
       * Bottom inset mirrors BottomNav's idiom: the designed 40px is the
       * floor, so the pad never sits inside the home-indicator gesture area
       * on a standalone PWA. Desktop keeps its own designed spacing.
       */}
      <div className="grid grid-cols-3 gap-[14px] px-[34px] pb-[max(env(safe-area-inset-bottom),40px)] md:mx-auto md:grid-cols-[repeat(3,84px)] md:gap-3 md:px-0 md:pb-16">
        {KEYS.map((key) => (
          <button
            key={key}
            type="button"
            disabled={busy}
            onPointerDown={() => setPressed(key)}
            onPointerUp={() => setPressed(null)}
            onPointerLeave={() => setPressed(null)}
            onClick={() => press(key)}
            className={clsx(
              'h-[66px] rounded-field border font-mono text-[26px] disabled:opacity-40 md:h-[60px] md:text-[22px]',
              pressed === key
                ? 'border-edge-strong bg-hairline'
                : 'border-hairline bg-surface'
            )}
          >
            {key}
          </button>
        ))}

        {/*
         * Biometric unlock is designed but not built — see the backlog.
         * `--faint` alone reads as the design's disabled label at ~4:1 on
         * `--page`; adding opacity-40 dropped it to ~1.6:1 and made it
         * effectively invisible in daylight.
         */}
        <span className="flex h-[66px] items-center justify-center font-mono text-xs text-faint md:h-[60px]">
          face id
        </span>

        <button
          type="button"
          disabled={busy}
          onPointerDown={() => setPressed('0')}
          onPointerUp={() => setPressed(null)}
          onPointerLeave={() => setPressed(null)}
          onClick={() => press('0')}
          className={clsx(
            'h-[66px] rounded-field border font-mono text-[26px] disabled:opacity-40 md:h-[60px] md:text-[22px]',
            pressed === '0' ? 'border-edge-strong bg-hairline' : 'border-hairline bg-surface'
          )}
        >
          0
        </button>

        <button
          type="button"
          onClick={backspace}
          aria-label="Delete"
          className="flex h-[66px] items-center justify-center font-mono text-xl text-faint md:h-[60px]"
        >
          ⌫
        </button>
      </div>
    </main>
  );
}
