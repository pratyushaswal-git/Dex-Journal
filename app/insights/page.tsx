'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/db';
import { AppShell } from '@/components/AppShell';
import { Bar } from '@/components/Skeleton';
import { useLoading } from '@/lib/useLoading';

/**
 * Insights — deferred, deliberately.
 *
 * The panels are worthless below ~30 trades and misleading below 100: a 100%
 * win rate over three trades is noise, not a pattern. Rather than ship panels
 * that would spend their first month showing suppression chips, the screen
 * states the threshold and counts toward it.
 */

/** Below this, every panel in the design suppresses anyway. */
const THRESHOLD = 30;

const PANELS = [
  'Entry hour',
  'Source ranking',
  'Chain',
  'Hold duration',
  'Entry mcap band',
  'Day of week',
  'Sequence effect',
];

export default function InsightsPage() {
  const settled = useLiveQuery(
    () => db.trades.filter((t) => t.status !== 'open').count(),
    [],
    undefined
  );

  const loading = useLoading(settled);
  const count = settled ?? 0;
  const remaining = Math.max(THRESHOLD - count, 0);

  return (
    <AppShell>
      <header className="flex items-baseline justify-between border-b border-hairline px-gutter pb-3.5 pt-6 md:px-7 md:pb-[18px]">
        <h1 className="text-[22px] font-semibold tracking-[-0.015em]">Insights</h1>
        <span className="font-mono text-[11px] text-faint">
          {loading ? '—' : count} settled
        </span>
      </header>

      <div className="flex flex-1 flex-col items-center justify-center gap-7 px-gutter py-16">
        <div className="flex flex-col items-center gap-3">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-faint">
            Coming soon
          </span>
          <p className="max-w-[320px] text-center text-[13px] leading-relaxed text-muted">
            Pattern analysis needs history to be worth reading. A 100% win rate
            over three trades is noise.
          </p>
        </div>

        {/*
         * The same suppression chip the panels themselves will use. It states
         * a count, so it waits for one — "Need 30 more trades" printed over an
         * unread database is a number nobody checked.
         */}
        {loading ? (
          <span className="flex items-center rounded-meta border border-hairline px-2 py-1">
            <Bar w="118px" h={12} dim />
          </span>
        ) : (
          <span className="rounded-meta border border-hairline px-2 py-1 font-mono text-xs text-muted">
            {remaining > 0
              ? `Need ${remaining} more ${remaining === 1 ? 'trade' : 'trades'}`
              : 'Enough history — panels next'}
          </span>
        )}

        <div className="flex flex-col items-center gap-2.5 border-t border-rule pt-6">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-faint">
            Planned
          </span>
          <ul className="flex max-w-[300px] flex-wrap justify-center gap-x-3 gap-y-1.5">
            {PANELS.map((panel) => (
              <li key={panel} className="font-mono text-[11px] text-faint">
                {panel}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </AppShell>
  );
}
