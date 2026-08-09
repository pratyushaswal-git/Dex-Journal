'use client';

import Link from 'next/link';

/**
 * The one empty state, used everywhere something is legitimately empty.
 *
 * Before this, each screen printed a lowercase fragment — `no trades yet`,
 * `nothing watched yet`, `nothing open` — which stated the obvious and offered
 * no way out. An empty screen is the one moment the app has to say what goes
 * here and how to put something in it.
 *
 * Restrained on purpose: no illustration, no colour. Win and loss are the only
 * saturated colours in this interface and an empty list is neither.
 */
export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body?: string;
  /** Optional single way out. `href` navigates, `onClick` acts in place. */
  action?: { label: string; href?: string; onClick?: () => void };
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-gutter py-12 text-center md:py-14">
      <p className="text-[15px] font-semibold tracking-[-0.01em] text-ink">{title}</p>

      {/*
       * Body is Archivo 13px in --muted — the design reserves IBM Plex Mono
       * for figures and micro-labels, never running prose. Its only
       * comparable element (Insights.dc.html:175) is set exactly this way.
       */}
      {body && (
        <p className="max-w-[300px] text-[13px] leading-[1.55] text-muted">
          {body}
        </p>
      )}

      {action &&
        (action.href ? (
          <Link
            href={action.href}
            className="mt-2 flex h-chip items-center rounded-control border border-hairline px-5 font-mono text-[11px] tracking-[0.04em] text-muted active:bg-sunken active:text-ink"
          >
            {action.label}
          </Link>
        ) : (
          <button
            type="button"
            onClick={action.onClick}
            className="mt-2 flex h-chip items-center rounded-control border border-hairline px-5 font-mono text-[11px] tracking-[0.04em] text-muted active:bg-sunken active:text-ink"
          >
            {action.label}
          </button>
        ))}
    </div>
  );
}
