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
      if (locked || status.kind === 'checking') return;
      setPin((current) => {
        if (current.length >= PIN_LENGTH) return current;
        const next = current + digit;
        if (next.length === PIN_LENGTH) void submit(next);
        return next;
      });
    },
    [locked, status.kind, submit]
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
    <main className="flex min-h-[100dvh] flex-col bg-page">
      <div className="flex flex-1 flex-col items-center justify-center gap-[26px]">
        <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-faint">
          DEX Journal
        </span>

        <div className="flex gap-4" role="status" aria-label={`${pin.length} of ${PIN_LENGTH} digits entered`}>
          {Array.from({ length: PIN_LENGTH }).map((_, index) => (
            <span
              key={index}
              className={clsx(
                'h-[11px] w-[11px] rounded-full',
                index < pin.length
                  ? 'bg-cta-bg'
                  : index === pin.length
                    ? 'bg-edge'
                    : 'bg-hairline'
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
          {status.kind === 'wrong' &&
            `wrong PIN · ${status.attemptsRemaining} ${status.attemptsRemaining === 1 ? 'try' : 'tries'} left`}
          {status.kind === 'locked' && `locked · ${status.retryAfterSeconds}s`}
          {status.kind === 'error' && status.message}
        </p>
      </div>

      <div className="grid grid-cols-3 gap-[14px] px-[34px] pb-10">
        {KEYS.map((key) => (
          <button
            key={key}
            type="button"
            disabled={locked}
            onPointerDown={() => setPressed(key)}
            onPointerUp={() => setPressed(null)}
            onPointerLeave={() => setPressed(null)}
            onClick={() => press(key)}
            className={clsx(
              'h-[66px] rounded-field border font-mono text-[26px] disabled:opacity-40',
              pressed === key
                ? 'border-edge-strong bg-hairline'
                : 'border-hairline bg-surface'
            )}
          >
            {key}
          </button>
        ))}

        {/* Biometric unlock is designed but not built — see the backlog. */}
        <span className="flex h-[66px] items-center justify-center font-mono text-xs text-faint opacity-40">
          face id
        </span>

        <button
          type="button"
          disabled={locked}
          onPointerDown={() => setPressed('0')}
          onPointerUp={() => setPressed(null)}
          onPointerLeave={() => setPressed(null)}
          onClick={() => press('0')}
          className={clsx(
            'h-[66px] rounded-field border font-mono text-[26px] disabled:opacity-40',
            pressed === '0' ? 'border-edge-strong bg-hairline' : 'border-hairline bg-surface'
          )}
        >
          0
        </button>

        <button
          type="button"
          onClick={backspace}
          aria-label="Delete"
          className="flex h-[66px] items-center justify-center font-mono text-xl text-faint"
        >
          ⌫
        </button>
      </div>
    </main>
  );
}
