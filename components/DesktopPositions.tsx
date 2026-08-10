'use client';

import clsx from 'clsx';
import { Multiple } from '@/components/Multiple';
import { CopyCA } from '@/components/CopyCA';
import { useTickWash } from '@/components/OpenPositions';
import { EmptyState } from '@/components/EmptyState';
import { DesktopPositionRowSkeleton } from '@/components/Skeleton';
import { formatDuration, formatMcap, formatUsd } from '@/lib/format';
import { holdMins, liveMultiple, pnlUsd } from '@/lib/metrics';
import type { PriceMap } from '@/lib/usePrices';
import type { Source, Trade } from '@/lib/types';

/**
 * The desktop open-positions column: 64px grid rows, then "Closed today".
 * Loaded only when a desktop viewport actually renders it.
 */

/** Desktop columns: ticker · entry → · live · multiple · copy. */
const DESKTOP_COLS = '1fr 150px 150px 118px 44px';

function DesktopRow({
  trade,
  live,
  sourceName,
  onClose,
}: {
  trade: Trade;
  live: ReturnType<PriceMap['get']>;
  sourceName: string;
  onClose: (trade: Trade) => void;
}) {
  const wash = useTickWash(live?.mcap ?? null);
  const running = live ? liveMultiple(trade, live.price) : null;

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
      style={{ gridTemplateColumns: DESKTOP_COLS }}
      className="grid h-16 w-full cursor-pointer items-center border-b border-rule px-7 text-left hover:bg-sunken"
    >
      <span className="flex flex-col gap-1">
        <span className="text-[15px] font-semibold tracking-[0.03em]">{trade.symbol}</span>
        <span className="font-mono text-[11px] text-faint">
          {sourceName} · {formatDuration(holdMins(trade))}
        </span>
      </span>

      <span className="text-right font-mono text-[13px] tabular-nums text-muted">
        {formatMcap(trade.entry_mcap)} →
      </span>

      <span className="text-right font-mono text-[15px] tabular-nums">
        <span
          className={clsx(
            'rounded-sm px-[5px] py-0.5 transition-colors duration-[600ms]',
            wash === 'up' && 'bg-win-wash',
            wash === 'down' && 'bg-loss-wash'
          )}
        >
          {live ? formatMcap(live.mcap) : '—'}
        </span>
      </span>

      <span className="flex justify-end">
        {running === null ? (
          <span className="font-mono text-[13px] text-faint">{formatUsd(trade.size_usd)}</span>
        ) : (
          <Multiple value={running} size="open" />
        )}
      </span>

      <span className="flex justify-end">
        <CopyCA
          address={trade.contract_address}
          label={`Copy ${trade.symbol} address`}
        />
      </span>
    </div>
  );
}

/**
 * Closed today. Desktop only — the phone has no room for it, and the header
 * strip already says how the day went.
 */
export function ClosedToday({ trades }: { trades: Trade[] }) {
  if (!trades.length) return null;

  return (
    <>
      <div className="border-b border-hairline px-7 pb-3 pt-[22px] font-mono text-[11px] uppercase tracking-[0.1em] text-muted">
        Closed today · {trades.length}
      </div>

      {trades.map((trade) => {
        const pnl = pnlUsd(trade);
        const rugged = trade.status === 'rugged';

        return (
          <div
            key={trade.id}
            style={{ gridTemplateColumns: DESKTOP_COLS }}
            className="grid h-row items-center border-b border-rule px-7 font-mono text-[13px] tabular-nums"
          >
            <span className="font-sans text-sm font-semibold tracking-[0.03em]">
              {trade.symbol}
            </span>
            <span className="text-right text-muted">{formatMcap(trade.entry_mcap)} →</span>
            <span className={clsx('text-right', rugged && 'text-muted')}>
              {rugged ? '0 · rug' : formatMcap(trade.exit_mcap)}
            </span>
            <span
              className={clsx(
                'text-right',
                rugged ? 'text-faint' : (pnl ?? 0) >= 0 ? 'text-win' : 'text-loss'
              )}
            >
              {formatUsd(pnl, { signed: true })}
            </span>
            <span className="flex justify-end">
              <CopyCA
                address={trade.contract_address}
                label={`Copy ${trade.symbol} address`}
              />
            </span>
          </div>
        );
      })}
    </>
  );
}


export function DesktopPositions({
  open,
  settledToday,
  prices,
  sources,
  loading,
  onClose,
}: {
  open: Trade[];
  settledToday: Trade[];
  prices: PriceMap;
  sources: Source[];
  loading?: boolean;
  onClose: (trade: Trade) => void;
}) {
  return (
    <>
      <div className="flex items-baseline justify-between border-b border-hairline px-7 pb-3 pt-[22px]">
        <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted">
          Open · {loading ? '—' : open.length}
        </span>
        <span className="font-mono text-[11px] tabular-nums text-faint">
          refresh 30s · click a row to close
        </span>
      </div>

      {loading ? (
        <div aria-hidden>
          {[0, 1, 2].map((row) => (
            <DesktopPositionRowSkeleton key={row} columns={DESKTOP_COLS} />
          ))}
        </div>
      ) : open.length === 0 ? (
        <EmptyState
          title="No open positions"
          body="Log a trade and it appears here, repricing every 30 seconds. Click a row to close it."
        />
      ) : (
        open.map((trade) => (
          <DesktopRow
            key={trade.id}
            trade={trade}
            live={prices.get(trade.contract_address)}
            sourceName={sources.find((s) => s.id === trade.source_id)?.name ?? ''}
            onClose={onClose}
          />
        ))
      )}

      <ClosedToday trades={settledToday} />
    </>
  );
}
