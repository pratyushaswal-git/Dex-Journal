'use client';

import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { Multiple } from '@/components/Multiple';
import { CopyCA } from '@/components/CopyCA';
import { formatDuration, formatMcap, formatUsd } from '@/lib/format';
import { holdMins, isOvernight, liveMultiple } from '@/lib/metrics';
import type { PriceMap } from '@/lib/usePrices';
import type { Source, Trade } from '@/lib/types';

/**
 * 52px rows: ticker, entry mcap → live mcap · hold time, the split multiple,
 * source.
 *
 * On refresh only the two glyph groups that changed cross-fade, and the cell
 * behind the live mcap holds a wash of win or loss for 600ms before decaying.
 * Tabular figures mean digits swap in place, so the row never reflows.
 */

const WASH_MS = 600;

/** Flashes a win/loss wash when the value changes, then decays. */
export function useTickWash(value: number | null | undefined) {
  const previous = useRef<number | null | undefined>(value);
  const [wash, setWash] = useState<'up' | 'down' | null>(null);

  useEffect(() => {
    const before = previous.current;
    previous.current = value;

    if (before == null || value == null || before === value) return;

    setWash(value > before ? 'up' : 'down');
    const timer = setTimeout(() => setWash(null), WASH_MS);
    return () => clearTimeout(timer);
  }, [value]);

  return wash;
}

function PositionRow({
  trade,
  live,
  sourceName,
  timezone,
  rolloverHour,
  onClose,
}: {
  trade: Trade;
  live: ReturnType<PriceMap['get']>;
  sourceName: string;
  timezone: string;
  rolloverHour: number;
  onClose: (trade: Trade) => void;
}) {
  const wash = useTickWash(live?.mcap ?? null);
  const running = live ? liveMultiple(trade, live.price) : null;
  const overnight = isOvernight(trade, timezone, rolloverHour);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onClose(trade)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClose(trade);
        }
      }}
      className="flex h-row w-full cursor-pointer items-center justify-between border-t border-rule text-left"
    >
      <span className="flex flex-col gap-1">
        <span className="text-sm font-semibold tracking-[0.03em]">{trade.symbol}</span>
        <span className="font-mono text-[11px] tabular-nums text-faint">
          {formatMcap(trade.entry_mcap)} →{' '}
          <span
            /*
             * Asymmetric wash: full colour in one frame when the value
             * changes, then a 600ms decay when it clears. The old code put
             * `transition-colors duration-[600ms]` on both directions, so
             * the wash ramped up over 600ms and was cleared at 600ms —
             * it never reached full and looked like a 1.2s pulse. The
             * design wants an immediate hit that fades.
             */
            className={clsx(
              'rounded-sm px-[3px] py-px text-muted',
              wash ? '' : 'transition-colors duration-[600ms]',
              wash === 'up' && 'bg-win-wash',
              wash === 'down' && 'bg-loss-wash'
            )}
          >
            {live ? formatMcap(live.mcap) : '—'}
          </span>{' '}
          ·{' '}
          <span className={overnight ? 'text-warn' : undefined}>
            {formatDuration(holdMins(trade))}
          </span>
        </span>
      </span>

      <span className="flex items-center gap-1">
        <span className="flex flex-col items-end gap-[3px]">
          {running === null ? (
            <span className="font-mono text-[11px] tabular-nums text-faint">
              {formatUsd(trade.size_usd)}
            </span>
          ) : (
            <Multiple value={running} size="row" />
          )}
          <span className="font-mono text-[10px] text-faint">{sourceName}</span>
        </span>
        <CopyCA
          address={trade.contract_address}
          label={`Copy ${trade.symbol} address`}
        />
      </span>
    </div>
  );
}

export function OpenPositions({
  trades,
  prices,
  sources,
  timezone,
  rolloverHour,
  deployedUsd,
  onClose,
}: {
  trades: Trade[];
  prices: PriceMap;
  sources: Source[];
  timezone: string;
  rolloverHour: number;
  deployedUsd: number;
  onClose: (trade: Trade) => void;
}) {
  if (!trades.length) return null;

  return (
    /*
     * The section shrinks and its rows scroll, so a long list takes the space
     * the screen has rather than pushing the form off the bottom — and its
     * count line stays put while you scroll through them.
     */
    <section className="mt-5 flex min-h-0 flex-col gap-0.5 border-t border-hairline px-gutter pb-1 pt-3">
      <div className="flex shrink-0 items-baseline justify-between pb-1.5">
        <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted">
          Open · {trades.length}
        </span>
        <span className="font-mono text-[11px] tabular-nums text-faint">
          {formatUsd(deployedUsd)} deployed
        </span>
      </div>

      {/*
       * Capped at 42dvh so a long list cannot walk the form up the screen.
       * Logging speed is the product: the paste target stays in the lower
       * two-thirds no matter how many positions are open, and the surplus
       * rows scroll.
       */}
      <div className="flex max-h-[42dvh] min-h-0 flex-col gap-0.5 overflow-y-auto">
        {trades.map((trade) => (
          <PositionRow
            key={trade.id}
            trade={trade}
            live={prices.get(trade.contract_address)}
            sourceName={sources.find((s) => s.id === trade.source_id)?.name ?? ''}
            timezone={timezone}
            rolloverHour={rolloverHour}
            onClose={onClose}
          />
        ))}
      </div>
    </section>
  );
}
