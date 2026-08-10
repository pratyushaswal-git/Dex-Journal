'use client';

import { useState } from 'react';
import { Multiple } from '@/components/Multiple';
import { formatDuration, formatMcap, formatPrice, formatUsd } from '@/lib/format';
import { holdMins } from '@/lib/metrics';
import { useTradeMutations } from '@/lib/resources';
import type { ResolvedToken } from '@/lib/dexscreener';
import type { Trade } from '@/lib/types';

/**
 * The close sheet: the exit mcap about to be recorded, confirm, an optional
 * one-line note, and a separate Rugged action.
 *
 * The note appears here and nowhere else — never on entry.
 */

export function CloseSheet({
  trade,
  live,
  sourceName,
  onDone,
}: {
  trade: Trade;
  live: ResolvedToken | undefined;
  sourceName: string;
  onDone: () => void;
}) {
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { update: updateTrade } = useTradeMutations();

  const exitPrice = live?.price ?? null;
  const exitMcap = live?.mcap ?? null;
  const multiple = exitPrice ? exitPrice / trade.entry_price : null;
  const pnl = exitPrice ? trade.size_usd * (exitPrice / trade.entry_price - 1) : null;

  const close = async (rugged: boolean) => {
    if (saving) return;
    // A close needs a price unless it's a rug, where the pool is drained and
    // the fetch would return meaningless data anyway.
    if (!rugged && exitPrice === null) return;

    setSaving(true);
    setError(null);
    const now = new Date().toISOString();

    try {
      await updateTrade(trade.id, {
        exit_at: now,
        exit_mcap: rugged ? 0 : exitMcap,
        exit_price: rugged ? 0 : exitPrice,
        status: rugged ? 'rugged' : 'closed',
        note: note.trim() || null,
      });
      navigator.vibrate?.(15);
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end md:items-center md:justify-center md:p-8">
      <button
        type="button"
        aria-label="Dismiss"
        onClick={onDone}
        className="absolute inset-0 bg-deep/70"
      />

      <div className="relative flex flex-col gap-[18px] rounded-t-sheet border-t border-hairline bg-surface md:w-full md:max-w-[420px] md:rounded-card md:border px-gutter pb-7 pt-2.5">
        <span className="h-1 w-[38px] self-center rounded-sm bg-hairline md:hidden" />

        <div className="flex items-start justify-between">
          <span className="flex flex-col gap-1.5">
            <span className="text-xl font-semibold tracking-[0.02em]">{trade.symbol}</span>
            <span className="font-mono text-[11px] text-faint">
              {trade.chain} · {sourceName} · held {formatDuration(holdMins(trade))}
            </span>
          </span>
          <button type="button" onClick={onDone} className="-my-3 py-3 text-sm text-muted">
            Close
          </button>
        </div>

        <div className="flex items-end justify-between border-y border-hairline py-5">
          <span className="flex flex-col gap-2">
            <span className="text-[10px] uppercase tracking-[0.12em] text-faint">
              Recording exit at
            </span>
            <span className="font-mono text-[26px] tabular-nums">
              {formatMcap(exitMcap)}
            </span>
            <span className="font-mono text-[11px] text-faint">
              from {formatMcap(trade.entry_mcap)} · {formatPrice(exitPrice)}
            </span>
          </span>

          <span className="flex flex-col items-end gap-1">
            {multiple === null ? (
              <span className="font-mono text-sm text-faint">waiting for price</span>
            ) : (
              <>
                <Multiple value={multiple} size="hero" />
                <span
                  className={`font-mono text-[17px] tabular-nums ${
                    (pnl ?? 0) >= 0 ? 'text-win' : 'text-loss'
                  }`}
                >
                  {formatUsd(pnl, { signed: true })}
                </span>
              </>
            )}
          </span>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-[10px] uppercase tracking-[0.12em] text-faint">
            Note · optional
          </span>
          <input
            type="text"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="one line"
            className="h-12 rounded-field border border-hairline bg-input px-3.5 text-sm text-ink outline-none placeholder:text-faint focus:border-focus focus:shadow-focus"
          />
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            disabled={saving || exitPrice === null}
            onClick={() => void close(false)}
            className="h-btn-sheet rounded-control bg-cta-bg text-[15px] font-semibold text-cta-ink active:bg-cta-press disabled:bg-input disabled:text-faint"
          >
            Confirm exit at {formatMcap(exitMcap)}
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => void close(true)}
            className="h-btn rounded-control border border-loss-edge text-[15px] font-medium text-loss"
          >
            Rugged
          </button>

          <p className="text-center font-mono text-[10px] leading-relaxed text-faint">
            Rugged records exit 0 · −1.00x · {formatUsd(-trade.size_usd, { signed: true })}
          </p>

          {error && (
            <p className="text-center font-mono text-[11px] text-loss">{error}</p>
          )}
        </div>
      </div>
    </div>
  );
}
