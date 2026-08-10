'use client';

import { useState } from 'react';
import clsx from 'clsx';

/**
 * Copy a contract address to the clipboard, with a quiet check for 600ms
 * afterwards. Sits on the watchlist row, the open-position row, the desktop
 * variants of both, and the trade detail.
 *
 * 32×32 button on the row's natural height; the -my-3 py-3 trick grows the
 * tap target to 44px without displacing anything (Session 19's rule).
 *
 * Falls back to a hidden textarea + execCommand where the clipboard API is
 * unavailable — an app running over a non-secure origin, or a webview that
 * hasn't granted the permission.
 */

async function copy(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Denied or unavailable — fall through.
  }
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export function CopyCA({
  address,
  className,
  label = 'Copy contract address',
}: {
  address: string;
  className?: string;
  /** aria-label — override when a row has several copy buttons. */
  label?: string;
}) {
  const [copied, setCopied] = useState(false);

  const onClick = async (event: React.MouseEvent) => {
    // These live on rows that themselves react to a tap (expand the watchlist
    // row, open the close sheet). The copy button is a nested action, so its
    // click must not bubble up.
    event.stopPropagation();

    const ok = await copy(address);
    if (!ok) return;

    navigator.vibrate?.(10);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 600);
  };

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={clsx(
        '-my-3 flex h-11 w-11 items-center justify-center py-3',
        className
      )}
    >
      {/*
       * The inner box carries the visible chrome, so the 44px hit area sits
       * around a 28×28 target and the row height doesn't need to grow.
       */}
      <span
        className={clsx(
          'flex h-7 w-7 items-center justify-center rounded-control border',
          copied
            ? 'border-win-edge bg-surface text-win'
            : 'border-hairline bg-surface text-muted active:bg-input active:text-ink'
        )}
      >
        {copied ? (
          <svg viewBox="0 0 14 14" width="12" height="12" aria-hidden>
            <path
              d="M3 7.5 L6 10.5 L11 4.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        ) : (
          <svg viewBox="0 0 14 14" width="12" height="12" aria-hidden>
            {/* Two-page glyph — one sheet peeking behind another. */}
            <rect
              x="4"
              y="2"
              width="8"
              height="9"
              rx="1.2"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.2"
            />
            <path
              d="M2.6 4.6 L2.6 12 A0.6 0.6 0 0 0 3.2 12.6 L9 12.6"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </span>
    </button>
  );
}
