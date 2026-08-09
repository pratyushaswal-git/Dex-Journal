'use client';

import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { Multiple } from '@/components/Multiple';
import { truncateAddress } from '@/lib/address';
import {
  formatDuration,
  formatMcap,
  formatPrice,
  formatUsd,
} from '@/lib/format';
import { holdMins, multiple, pnlUsd } from '@/lib/metrics';
import { deleteTrade, putTrade } from '@/lib/outbox';
import type { Source, Trade } from '@/lib/types';

/**
 * Trade detail: full timestamps, the note, and inline editing — mistyped
 * sizes happen, and fixing one should be two taps rather than a re-entry.
 */

function Row({
  label,
  children,
  last = false,
}: {
  label: string;
  children: React.ReactNode;
  last?: boolean;
}) {
  return (
    <div
      className={clsx(
        'flex items-baseline justify-between gap-4 py-3',
        !last && 'border-b border-rule'
      )}
    >
      <span className="shrink-0 text-[11px] uppercase tracking-[0.08em] text-faint">
        {label}
      </span>
      <span className="text-right font-mono text-[13px] tabular-nums text-ink">
        {children}
      </span>
    </div>
  );
}

function timestamp(iso: string | null, timeZone: string): string {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'short',
    timeStyle: 'medium',
    hour12: false,
    timeZone,
  }).format(new Date(iso));
}

export function TradeDetail({
  trade,
  sources,
  timeZone,
  onClose,
}: {
  trade: Trade;
  sources: Source[];
  timeZone: string;
  onClose: () => void;
}) {
  const [editingSize, setEditingSize] = useState(false);
  const [size, setSize] = useState(String(trade.size_usd));
  const [note, setNote] = useState(trade.note ?? '');
  const [noteDirty, setNoteDirty] = useState(false);

  const rugged = trade.status === 'rugged';
  const value = multiple(trade);
  const pnl = pnlUsd(trade);
  const source = sources.find((s) => s.id === trade.source_id)?.name ?? '—';

  const persist = async (patch: Partial<Trade>) => {
    await putTrade({ ...trade, ...patch, updated_at: new Date().toISOString() });
  };

  const saveSize = async () => {
    const next = Number(size);
    if (Number.isFinite(next) && next > 0 && next !== trade.size_usd) {
      await persist({ size_usd: next });
    }
    setEditingSize(false);
  };

  const remove = async () => {
    await deleteTrade(trade.id);
    onClose();
  };

  /**
   * Hardware back should close the detail rather than leave the Journal.
   * We push one history entry with a marker on mount; a popstate collapses to
   * onClose. On unmount we pop only our own entry — if the user closed via
   * back(), the popstate already ran and history no longer carries the
   * marker, so cleanup is a no-op. Empty URL keeps location.search alone, so
   * this cannot collide with the journal's replaceState filter persistence.
   *
   * Guarded against React StrictMode double-invocation in dev, which would
   * otherwise push two entries on mount and pop two on close, walking the
   * user past /journal to whatever preceded it.
   */
  useEffect(() => {
    // The listener only exists to catch the hardware back button — nothing
    // else. Closing by tapping `← Journal` or `Delete` simply unmounts; the
    // pushed history entry lingers, and the next real navigation absorbs it.
    // No cleanup pop, deliberately: React StrictMode's dev double-invoke
    // would otherwise walk the user past /journal, and every attempt to
    // reconcile that with the popstate flow ends up racing itself.
    if (!window.history.state?.dexDetail) {
      window.history.pushState({ dexDetail: true }, '');
    }
    const onPop = () => onClose();
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
    // onClose identity changes on every parent render; re-running the effect
    // would push a fresh entry each time. Bind once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    /*
     * The overlay stops at the nav on mobile so the design's "detail with the
     * nav visible and Journal active" holds; desktop covers the full viewport
     * as before. `bottom-nav-clear` matches BottomNav's height so it works
     * whether or not the safe-area inset is present.
     */
    <div className="fixed inset-x-0 top-0 z-40 overflow-y-auto bg-page bottom-[calc(62px+max(env(safe-area-inset-bottom),10px))] md:inset-0 md:z-50 md:grid md:place-items-center md:bg-deep/70 md:p-8">
      <div className="w-full md:max-w-[520px] md:overflow-hidden md:rounded-card md:border md:border-hairline md:bg-page">
      {/*
       * Both header controls sit at 44px via padding, so a mis-tap 6px from
       * a destructive Delete no longer costs a row. Their visual placement
       * inside a 44px header hasn't moved.
       */}
      <header className="flex items-center justify-between border-b border-hairline px-gutter pb-3 pt-6 md:pt-5">
        <button type="button" onClick={onClose} className="-my-3 -ml-3 py-3 pl-3 pr-3 text-sm text-muted">
          ← Journal
        </button>
        <button type="button" onClick={() => void remove()} className="-my-3 -mr-3 py-3 pl-3 pr-3 text-sm text-muted">
          Delete
        </button>
      </header>

      <div className="flex items-start justify-between border-b border-hairline px-gutter py-5">
        <span className="flex flex-col gap-1.5">
          <span className="flex items-baseline gap-2">
            <span className="text-xl font-semibold tracking-[0.03em]">{trade.symbol}</span>
            <span className="text-[13px] text-muted">{trade.token_name}</span>
          </span>
          <span className="font-mono text-[11px] text-faint">
            {trade.chain}
            {trade.dex ? ` · ${trade.dex}` : ''} ·{' '}
            {truncateAddress(trade.contract_address, 4, 4)}
          </span>
        </span>

        {value !== null && (
          <span className="flex flex-col items-end gap-1">
            <Multiple value={value} size="detail" rugged={rugged} />
            <span
              className={clsx(
                'font-mono text-base tabular-nums',
                rugged ? 'text-faint' : (pnl ?? 0) >= 0 ? 'text-win' : 'text-loss'
              )}
            >
              {formatUsd(pnl, { signed: true })}
            </span>
          </span>
        )}
      </div>

      <div className="flex flex-col px-gutter">
        <Row label="Size">
          {editingSize ? (
            <span className="flex items-center gap-3">
              <span className="text-muted">$</span>
              <input
                autoFocus
                value={size}
                inputMode="decimal"
                onChange={(e) => setSize(e.target.value.replace(/[^\d.]/g, ''))}
                onKeyDown={(e) => e.key === 'Enter' && void saveSize()}
                className="w-20 bg-transparent text-right font-mono text-[13px] text-ink outline-none"
              />
              <button type="button" onClick={() => void saveSize()} className="-my-3 py-3 pl-2 text-xs text-muted">
                save
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setEditingSize(true)}
              className="-my-3 min-w-[44px] px-3 py-3 text-right"
            >
              {formatUsd(trade.size_usd)}
            </button>
          )}
        </Row>

        <Row label="Source">{source}</Row>

        <Row label="Entry">
          {formatMcap(trade.entry_mcap)} · {formatPrice(trade.entry_price)}
          <span className="ml-3 text-faint">{timestamp(trade.entry_at, timeZone)}</span>
        </Row>

        <Row label="Exit">
          {trade.status === 'open' ? (
            <span className="text-faint">open</span>
          ) : (
            <>
              {rugged ? '0' : formatMcap(trade.exit_mcap)} ·{' '}
              {rugged ? '—' : formatPrice(trade.exit_price)}
              <span className="ml-3 text-faint">{timestamp(trade.exit_at, timeZone)}</span>
            </>
          )}
        </Row>

        <Row label="Held">{formatDuration(holdMins(trade))}</Row>

        <Row label="Method">
          <span className={trade.entry_method === 'manual' ? 'text-warn' : undefined}>
            {trade.entry_method}
          </span>
        </Row>

        <Row label="Note" last>
          <input
            value={note}
            placeholder="—"
            onChange={(e) => {
              setNote(e.target.value);
              setNoteDirty(true);
            }}
            onBlur={() => {
              if (noteDirty) {
                void persist({ note: note.trim() || null });
                setNoteDirty(false);
              }
            }}
            className="-my-3 h-[44px] w-full bg-transparent px-1 text-right font-sans text-[13px] text-ink outline-none placeholder:text-faint"
          />
        </Row>
      </div>
      </div>
    </div>
  );
}
