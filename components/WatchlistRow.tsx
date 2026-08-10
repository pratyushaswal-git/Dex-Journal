'use client';

import clsx from 'clsx';
import { chainLabel } from '@/components/TradeRows';
import { CopyCA } from '@/components/CopyCA';
import { formatMcap, formatPrice, formatPercent, formatDuration } from '@/lib/format';
import type { ResolvedToken } from '@/lib/dexscreener';
import type { WatchlistEntry, WatchlistList } from '@/lib/types';

/**
 * A watchlist row. The delta since it was added is the whole point — it shows
 * what you would have made — so it is the only figure allowed to be large.
 */

/** Computed from price, not mcap, for the same reason P&L is. */
export function delta(entry: WatchlistEntry, live: ResolvedToken | undefined): number | null {
  if (!live) return null;
  if (entry.added_price && entry.added_price > 0) {
    return live.price / entry.added_price - 1;
  }
  // Pre-migration rows carry no added price; fall back to mcap so an old entry
  // still shows something true rather than a dash forever.
  if (entry.added_mcap && entry.added_mcap > 0 && live.mcap) {
    return live.mcap / entry.added_mcap - 1;
  }
  return null;
}

function ageLabel(createdAt: string): string {
  const minutes = (Date.now() - new Date(createdAt).getTime()) / 60_000;
  return `${formatDuration(minutes)} ago`;
}

export function WatchlistRow({
  entry,
  live,
  lists,
  expanded,
  onToggle,
  onLogTrade,
  onRemove,
  onMove,
}: {
  entry: WatchlistEntry;
  live: ResolvedToken | undefined;
  lists: WatchlistList[];
  expanded: boolean;
  onToggle: () => void;
  onLogTrade: (entry: WatchlistEntry) => void;
  onRemove: (entry: WatchlistEntry) => void;
  onMove: (entry: WatchlistEntry, listId: string | null) => void;
}) {
  const change = delta(entry, live);

  return (
    <div className="flex flex-col gap-3 border-b border-rule px-gutter py-4">
      {/*
       * The row is the only route to Log trade and remove — the design draws
       * one row permanently expanded, so nothing here signals interactivity
       * on its own. A pressable full-width button with a rotating chevron on
       * the right earns that signal without changing the row's silhouette.
       * 120ms is allowed off the log form.
       */}
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className="-mx-1 flex w-[calc(100%+8px)] items-center justify-between gap-3 rounded-control px-1 py-1 text-left transition-colors active:bg-sunken"
      >
        <span className="flex flex-1 items-start justify-between gap-3">
        <span className="flex flex-col gap-1.5">
          <span className="flex items-baseline gap-[9px]">
            <span className="text-base font-semibold tracking-[0.03em]">
              {entry.symbol ?? '—'}
            </span>
            <span className="rounded-meta border border-hairline px-[5px] py-0.5 font-mono text-[10px] text-faint">
              {chainLabel(entry.chain)}
            </span>
          </span>
          <span className="font-mono text-[11px] tabular-nums text-faint">
            added {formatMcap(entry.added_mcap)}
            {entry.added_price ? ` · ${formatPrice(entry.added_price)}` : ''}
          </span>
          <span className="font-mono text-[11px] tabular-nums text-faint">
            {ageLabel(entry.created_at)}
          </span>
        </span>

        <span className="flex flex-col items-end gap-1">
          <span
            className={clsx(
              'font-mono text-2xl tabular-nums',
              change === null ? 'text-faint' : change >= 0 ? 'text-win' : 'text-loss'
            )}
          >
            {change === null
              ? '—'
              : `${change >= 0 ? '+' : '−'}${formatPercent(Math.abs(change))}`}
          </span>
          <span className="font-mono text-xs tabular-nums text-muted">
            now {live ? formatMcap(live.mcap) : '—'}
          </span>
          <span className="font-mono text-xs tabular-nums text-muted">
            {live ? formatPrice(live.price) : ''}
          </span>
        </span>
        </span>
        <svg
          aria-hidden
          viewBox="0 0 12 12"
          width="12"
          height="12"
          style={{ transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 120ms' }}
          className="shrink-0 text-faint"
        >
          <path d="M2 4 L6 8 L10 4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {entry.note && (
        <p className="font-mono text-[11px] text-faint">{entry.note}</p>
      )}

      {expanded && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onLogTrade(entry)}
              className="h-chip flex-1 rounded-control border border-hairline bg-input text-sm font-medium"
            >
              Log trade
            </button>
            <CopyCA
              address={entry.contract_address}
              label={`Copy ${entry.symbol ?? 'contract'} address`}
            />
            <button
              type="button"
              onClick={() => onRemove(entry)}
              aria-label={`Remove ${entry.symbol}`}
              className="h-chip w-14 rounded-control border border-hairline text-sm text-faint"
            >
              ×
            </button>
          </div>

          {/* Not in the design mock, which shows no list assignment at all —
              but without it an entry could only ever be filed at add time. */}
          {lists.length > 0 && (
            <label className="flex h-chip items-center justify-between gap-3 rounded-control border border-hairline bg-input px-3.5">
              <span className="text-[11px] uppercase tracking-[0.08em] text-faint">
                List
              </span>
              <select
                value={entry.list_id ?? lists.find((l) => l.is_default)?.id ?? ''}
                onChange={(event) => onMove(entry, event.target.value || null)}
                aria-label={`List for ${entry.symbol}`}
                className="bg-transparent text-right text-sm text-ink outline-none"
              >
                {lists.map((list) => (
                  <option key={list.id} value={list.id}>
                    {list.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}
    </div>
  );
}
