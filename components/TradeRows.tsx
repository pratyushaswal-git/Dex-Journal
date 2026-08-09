'use client';

import clsx from 'clsx';
import { Multiple } from '@/components/Multiple';
import {
  formatClock,
  formatDuration,
  formatMcap,
  formatUsd,
} from '@/lib/format';
import { holdMins, multiple, pnlUsd } from '@/lib/metrics';
import type { Source, Trade } from '@/lib/types';

/**
 * Mobile: stacked cards. Desktop: the full table. Never a horizontally
 * scrolling table on a phone.
 */

const CHAIN_LABEL: Record<string, string> = {
  solana: 'SOL',
  bsc: 'BNB',
  base: 'BASE',
  ethereum: 'ETH',
  arbitrum: 'ARB',
  polygon: 'POLY',
};

/** Full name — the filters sheet spells them out where cards abbreviate. */
const CHAIN_NAME: Record<string, string> = {
  solana: 'Solana',
  bsc: 'BNB',
  base: 'Base',
  ethereum: 'Ethereum',
  arbitrum: 'Arbitrum',
  polygon: 'Polygon',
};

export function chainLabel(chain: string): string {
  return CHAIN_LABEL[chain] ?? chain.slice(0, 4).toUpperCase();
}

export function chainName(chain: string): string {
  return CHAIN_NAME[chain] ?? chain.charAt(0).toUpperCase() + chain.slice(1);
}

function sourceName(sources: Source[], id: string): string {
  return sources.find((s) => s.id === id)?.name ?? '';
}

/** The displayed multiple: open positions have none yet. */
function displayMultiple(trade: Trade): number | null {
  const value = multiple(trade);
  return value === null ? null : value;
}

/* ------------------------------ mobile card ------------------------------ */

export function TradeCard({
  trade,
  sources,
  timeZone,
  onOpen,
}: {
  trade: Trade;
  sources: Source[];
  timeZone: string;
  onOpen: (trade: Trade) => void;
}) {
  const rugged = trade.status === 'rugged';
  const value = displayMultiple(trade);
  const pnl = pnlUsd(trade);

  return (
    <button
      type="button"
      onClick={() => onOpen(trade)}
      className="flex w-full items-start justify-between border-t border-rule px-gutter py-3.5 text-left"
    >
      <span className="flex flex-col gap-[7px]">
        <span className="flex items-baseline gap-[9px]">
          <span className="text-base font-semibold tracking-[0.03em]">{trade.symbol}</span>
          <span className="rounded-meta border border-hairline px-[5px] py-0.5 font-mono text-[10px] text-faint">
            {chainLabel(trade.chain)}
          </span>
          {rugged && <span className="font-mono text-[10px] text-loss">rugged</span>}
        </span>

        <span className="font-mono text-[11px] tabular-nums text-muted">
          {formatMcap(trade.entry_mcap)} →{' '}
          {trade.status === 'open' ? 'open' : formatMcap(trade.exit_mcap)} ·{' '}
          {formatDuration(holdMins(trade))}
        </span>

        <span className="font-mono text-[11px] tabular-nums text-faint">
          {formatUsd(trade.size_usd)} · {sourceName(sources, trade.source_id)} ·{' '}
          {formatClock(trade.entry_at, timeZone)}
        </span>
      </span>

      <span className="flex flex-col items-end gap-[5px]">
        {value === null ? (
          <span className="font-mono text-[11px] text-faint">open</span>
        ) : (
          <>
            <Multiple value={value} size="card" rugged={rugged} />
            <span
              className={clsx(
                'font-mono text-sm tabular-nums',
                rugged ? 'text-faint' : (pnl ?? 0) >= 0 ? 'text-win' : 'text-loss'
              )}
            >
              {formatUsd(pnl, { signed: true })}
            </span>
          </>
        )}
      </span>
    </button>
  );
}

/* ----------------------------- desktop table ----------------------------- */

/** Exported so the loading skeleton can stand in the same ten columns. */
export const COLUMNS = '130px 96px 60px 88px 74px 84px 84px 100px 90px 84px';

export function TradeTable({
  trades,
  sources,
  timeZone,
  onOpen,
}: {
  trades: Trade[];
  sources: Source[];
  timeZone: string;
  onOpen: (trade: Trade) => void;
}) {
  return (
    <div className="min-w-[890px]">
      <div
        style={{ gridTemplateColumns: COLUMNS }}
        className="grid h-[34px] items-center border-b border-hairline text-[10px] uppercase tracking-[0.1em] text-faint"
      >
        <span>Date · time</span>
        <span>Ticker</span>
        <span>Chain</span>
        <span>Source</span>
        <span className="text-right">Size</span>
        <span className="text-right">Entry</span>
        <span className="text-right">Exit</span>
        <span className="text-right">Multiple</span>
        <span className="text-right">P&amp;L</span>
        <span className="text-right">Held</span>
      </div>

      {trades.map((trade) => {
        const rugged = trade.status === 'rugged';
        const value = displayMultiple(trade);
        const pnl = pnlUsd(trade);

        return (
          <button
            key={trade.id}
            type="button"
            onClick={() => onOpen(trade)}
            style={{ gridTemplateColumns: COLUMNS }}
            className="grid h-row w-full items-center border-b border-rule text-left font-mono text-[13px] tabular-nums hover:bg-sunken"
          >
            <span className="text-muted">
              {trade.entry_at.slice(5, 10)} {formatClock(trade.entry_at, timeZone)}
            </span>
            <span className="font-sans text-sm font-semibold tracking-[0.03em]">
              {trade.symbol}
            </span>
            <span className="text-[11px] text-faint">{chainLabel(trade.chain)}</span>
            <span className="font-sans text-[13px] text-muted">
              {sourceName(sources, trade.source_id)}
            </span>
            <span className="text-right">{formatUsd(trade.size_usd)}</span>
            <span className="text-right">{formatMcap(trade.entry_mcap)}</span>
            <span className="text-right text-muted">
              {rugged ? '0 · rug' : trade.status === 'open' ? '—' : formatMcap(trade.exit_mcap)}
            </span>
            <span className="text-right">
              {value === null ? (
                <span className="text-faint">open</span>
              ) : (
                <Multiple value={value} size="table" rugged={rugged} />
              )}
            </span>
            <span
              className={clsx(
                'text-right',
                pnl === null || rugged
                  ? 'text-faint'
                  : pnl >= 0
                    ? 'text-win'
                    : 'text-loss'
              )}
            >
              {pnl === null ? '—' : formatUsd(pnl, { signed: true })}
            </span>
            <span className="text-right text-muted">
              {formatDuration(holdMins(trade))}
            </span>
          </button>
        );
      })}
    </div>
  );
}
