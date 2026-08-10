'use client';

import clsx from 'clsx';
import { chainLabel } from '@/components/TradeRows';
import { CopyCA } from '@/components/CopyCA';
import { delta } from '@/components/WatchlistRow';
import { formatDuration, formatMcap, formatPercent, formatPrice } from '@/lib/format';
import type { PriceMap } from '@/lib/usePrices';
import type { WatchlistEntry, WatchlistList } from '@/lib/types';

/**
 * Desktop watchlist: the full table. Every figure the phone has to stack —
 * added mcap, added price, live mcap, live price — gets its own column, and
 * the delta stays the one large number because it is the reason the screen
 * exists.
 */

/** Exported so the loading skeleton can stand in the same eight columns. */
export const COLS = '1fr 70px 104px 118px 104px 118px 118px 190px';

function ageLabel(createdAt: string): string {
  return `${formatDuration((Date.now() - new Date(createdAt).getTime()) / 60_000)} ago`;
}

export function WatchlistTable({
  entries,
  prices,
  lists,
  onLogTrade,
  onRemove,
  onMove,
}: {
  entries: WatchlistEntry[];
  prices: PriceMap;
  lists: WatchlistList[];
  onLogTrade: (entry: WatchlistEntry) => void;
  onRemove: (entry: WatchlistEntry) => void;
  onMove: (entry: WatchlistEntry, listId: string | null) => void;
}) {
  return (
    <div className="min-w-[940px]">
      <div
        style={{ gridTemplateColumns: COLS }}
        className="grid h-9 items-center border-b border-hairline px-7 text-[10px] uppercase tracking-[0.1em] text-faint"
      >
        <span>Ticker</span>
        <span>Chain</span>
        <span className="text-right">Added mcap</span>
        <span className="text-right">Added price</span>
        <span className="text-right">Live mcap</span>
        <span className="text-right">Live price</span>
        <span className="text-right">Since added</span>
        <span className="text-right">Added</span>
      </div>

      {entries.map((entry) => {
        const live = prices.get(entry.contract_address);
        const change = delta(entry, live);

        return (
          <div
            key={entry.id}
            style={{ gridTemplateColumns: COLS }}
            className="grid h-[60px] items-center border-b border-rule px-7 font-mono text-sm tabular-nums hover:bg-sunken"
          >
            <span className="font-sans text-[15px] font-semibold tracking-[0.03em]">
              {entry.symbol ?? '—'}
            </span>
            <span className="text-[11px] text-faint">{chainLabel(entry.chain)}</span>
            <span className="text-right text-muted">{formatMcap(entry.added_mcap)}</span>
            <span className="text-right text-xs text-faint">
              {entry.added_price ? formatPrice(entry.added_price) : '—'}
            </span>
            <span className="text-right">{live ? formatMcap(live.mcap) : '—'}</span>
            <span className="text-right text-xs text-muted">
              {live ? formatPrice(live.price) : '—'}
            </span>
            <span
              className={clsx(
                'text-right text-xl',
                change === null ? 'text-faint' : change >= 0 ? 'text-win' : 'text-loss'
              )}
            >
              {change === null
                ? '—'
                : `${change >= 0 ? '+' : '−'}${formatPercent(Math.abs(change))}`}
            </span>

            <span className="flex items-center justify-end gap-2">
              <span className="text-[11px] text-faint">{ageLabel(entry.created_at)}</span>

              {lists.length > 0 && (
                <select
                  value={entry.list_id ?? lists.find((l) => l.is_default)?.id ?? ''}
                  onChange={(event) => onMove(entry, event.target.value || null)}
                  aria-label={`List for ${entry.symbol}`}
                  className="h-9 max-w-[96px] rounded-control border border-hairline bg-input px-2 font-sans text-[13px] text-muted outline-none"
                >
                  {lists.map((list) => (
                    <option key={list.id} value={list.id}>
                      {list.name}
                    </option>
                  ))}
                </select>
              )}

              <CopyCA
                address={entry.contract_address}
                label={`Copy ${entry.symbol ?? 'contract'} address`}
              />
              <button
                type="button"
                onClick={() => onLogTrade(entry)}
                className="h-9 rounded-control border border-hairline bg-input px-3.5 font-sans text-[13px] font-medium"
              >
                Log trade
              </button>
              <button
                type="button"
                onClick={() => onRemove(entry)}
                aria-label={`Remove ${entry.symbol}`}
                className="h-9 w-9 rounded-control border border-hairline text-faint"
              >
                ×
              </button>
            </span>
          </div>
        );
      })}
    </div>
  );
}
