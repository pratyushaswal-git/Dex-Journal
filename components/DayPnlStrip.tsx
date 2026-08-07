'use client';

import clsx from 'clsx';
import { formatUsd } from '@/lib/format';
import type { DayPnl } from '@/lib/journal';

/**
 * Last 30 trading days as bars above and below a zero axis. Tap to filter.
 *
 * Bars use --bar-win / --bar-loss — dimmed greens and reds that read as a
 * chart rather than as figures. The selected column promotes its bar to the
 * full --win / --loss and shows the number, which is the only place a figure
 * appears in the strip.
 */

const HALF_HEIGHT = 46;
const MIN_BAR = 2;

export function DayPnlStrip({
  days,
  selected,
  onSelect,
}: {
  days: DayPnl[];
  selected: string | null;
  onSelect: (day: string | null) => void;
}) {
  // Scale to the largest absolute day so the tallest bar just fills its half.
  const peak = Math.max(...days.map((d) => Math.abs(d.pnl)), 1);

  return (
    <div className="border-b border-hairline pb-3.5 pt-0.5">
      <div className="flex items-stretch gap-0 overflow-x-auto px-gutter">
        {days.map((day) => {
          const active = day.day === selected;
          const height = day.pnl === 0 ? 0 : Math.max(MIN_BAR, (Math.abs(day.pnl) / peak) * HALF_HEIGHT);
          const positive = day.pnl > 0;

          return (
            <button
              key={day.day}
              type="button"
              // Tapping the selected day clears the filter rather than
              // trapping you in it.
              onClick={() => onSelect(active ? null : day.day)}
              aria-label={`${day.day}: ${formatUsd(day.pnl, { signed: true })}, ${day.count} trades`}
              aria-pressed={active}
              className={clsx(
                'flex shrink-0 flex-col items-center',
                active ? 'w-[60px] rounded bg-strip-active' : 'w-11'
              )}
            >
              {/* Upper half: the bar on a winning day, the figure on a losing
                  one — the value always sits opposite its own bar. */}
              <span className="flex h-[46px] w-full items-end justify-center pb-0.5">
                {positive && (
                  <span
                    style={{ height }}
                    className={clsx(active ? 'w-[22px] bg-win' : 'w-[18px] bg-bar-win')}
                  />
                )}
                {active && day.pnl < 0 && (
                  <span className="pb-1.5 font-mono text-[13px] tabular-nums text-loss">
                    {formatUsd(day.pnl, { signed: true })}
                  </span>
                )}
              </span>

              <span className={clsx('h-px w-full', active ? 'bg-edge' : 'bg-hairline')} />

              <span className="flex h-[46px] w-full items-start justify-center pt-0.5">
                {day.pnl < 0 && (
                  <span
                    style={{ height }}
                    className={clsx(active ? 'w-[22px] bg-loss' : 'w-[18px] bg-bar-loss')}
                  />
                )}
                {active && positive && (
                  <span className="pt-1.5 font-mono text-[13px] tabular-nums text-win">
                    {formatUsd(day.pnl, { signed: true })}
                  </span>
                )}
              </span>

              <span
                className={clsx(
                  'font-mono text-[10px]',
                  active ? 'text-ink' : 'text-faint'
                )}
              >
                {day.day.slice(-2)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
