'use client';

import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { Multiple } from '@/components/Multiple';
import { CopyCA } from '@/components/CopyCA';
import { truncateAddress } from '@/lib/address';
import {
  formatClock,
  formatDate,
  formatDuration,
  formatMcap,
  formatPrice,
  formatUsd,
  tzOffset,
} from '@/lib/format';
import { holdMins, multiple, pnlUsd } from '@/lib/metrics';
import { useTradeMutations } from '@/lib/resources';
import type { Source, Trade } from '@/lib/types';

/**
 * Trade detail: full timestamps, the note, and inline editing — mistyped
 * sizes happen, and fixing one should be two taps rather than a re-entry.
 *
 * Rows are the design's `[118px] 1fr` grid so labels stack in one column and
 * values in another — nothing else aligns two mcap-and-price pairs like that.
 * `px-gutter` lives on the row rather than the container so the editing size
 * row can go full-bleed on --sunken without the gutter leaving a hole.
 */

function Row({
  label,
  children,
  last = false,
  tall = false,
  highlight = false,
}: {
  label: string;
  children: React.ReactNode;
  last?: boolean;
  /** Note row grows to fit its content; everything else is 52px. */
  tall?: boolean;
  /** Editing-mode background, per the design's `--sunken` treatment. */
  highlight?: boolean;
}) {
  return (
    <div
      className={clsx(
        'grid grid-cols-[118px_1fr] gap-3 px-gutter',
        tall ? 'min-h-[76px] items-start pt-4' : 'h-row items-center',
        !last && 'border-b border-rule',
        highlight && 'bg-sunken'
      )}
    >
      <span className="text-[11px] uppercase tracking-[0.08em] text-faint">
        {label}
      </span>
      <span className={clsx('font-mono text-sm tabular-nums text-ink', !tall && 'text-right')}>
        {children}
      </span>
    </div>
  );
}

function timestamp(iso: string | null, timeZone: string): string {
  if (!iso) return '—';
  return formatClock(iso, timeZone);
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
  const { update: updateTrade, remove: removeTrade } = useTradeMutations();

  const rugged = trade.status === 'rugged';
  const value = multiple(trade);
  const pnl = pnlUsd(trade);
  const isOpen = trade.status === 'open';
  const source = sources.find((s) => s.id === trade.source_id)?.name ?? '—';
  const offset = tzOffset(timeZone);

  const persist = async (patch: Partial<Trade>) => {
    try {
      await updateTrade(trade.id, patch);
    } catch {
      // Rolled back by SWR; leaving the sheet open is enough of a signal that
      // the change didn't stick — no toast infrastructure to reach for.
    }
  };

  const saveSize = async () => {
    const next = Number(size);
    if (Number.isFinite(next) && next > 0 && next !== trade.size_usd) {
      await persist({ size_usd: next });
    }
    setEditingSize(false);
  };

  const remove = async () => {
    try {
      await removeTrade(trade.id);
      onClose();
    } catch {
      // Same policy as persist — the row reappears optimistically.
    }
  };

  /**
   * Textarea grows with its content, so a wrapping note doesn't scroll
   * inside a fixed-height box.
   */
  const noteRef = useRef<HTMLTextAreaElement | null>(null);
  useEffect(() => {
    const el = noteRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [note]);

  /**
   * Hardware back should close the detail rather than leave the Journal.
   * See the paragraph in the previous revision — no cleanup pop, because
   * React StrictMode's dev double-invoke walked the user past /journal.
   */
  useEffect(() => {
    if (!window.history.state?.dexDetail) {
      window.history.pushState({ dexDetail: true }, '');
    }
    const onPop = () => onClose();
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    /*
     * The overlay stops at the nav on mobile so the design's "detail with the
     * nav visible and Journal active" holds; desktop covers the full viewport.
     */
    <div className="fixed inset-x-0 top-0 z-40 overflow-y-auto bg-page bottom-[calc(62px+max(env(safe-area-inset-bottom),10px))] md:inset-0 md:z-50 md:grid md:place-items-center md:bg-deep/70 md:p-8">
      <div className="w-full md:max-w-[520px] md:overflow-hidden md:rounded-card md:border md:border-hairline md:bg-page">
      <header className="flex items-center justify-between border-b border-hairline px-gutter pb-3 pt-6 md:pt-5">
        <button type="button" onClick={onClose} className="-my-3 -ml-3 py-3 pl-3 pr-3 text-sm text-muted">
          ← Journal
        </button>
        <button type="button" onClick={() => void remove()} className="-my-3 -mr-3 py-3 pl-3 pr-3 text-sm text-muted">
          Delete
        </button>
      </header>

      {/*
       * Header block: ticker at the design's 26/600/-0.02em, hero figures on
       * the right, baseline-aligned (align-items:flex-end so the ticker and
       * the multiple share their bottom edge). An open trade has no multiple
       * yet, so the right stack shows the size — a completely empty right
       * half was worse than the journal card's `open` treatment.
       */}
      <div className="flex items-end justify-between border-b border-hairline px-gutter py-5">
        <span className="flex flex-col gap-1.5">
          <span className="flex items-baseline gap-2">
            <span className="text-[26px] font-semibold leading-none tracking-[-0.02em]">
              {trade.symbol}
            </span>
            <span className="text-[13px] text-muted">{trade.token_name}</span>
          </span>
          <span className="flex items-center gap-1 font-mono text-[11px] text-faint">
            <span>
              {trade.chain}
              {trade.dex ? ` · ${trade.dex}` : ''} ·{' '}
              {truncateAddress(trade.contract_address, 4, 4)}
            </span>
            <CopyCA
              address={trade.contract_address}
              label={`Copy ${trade.symbol} address`}
            />
          </span>
        </span>

        {value !== null ? (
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
        ) : (
          <span className="flex flex-col items-end gap-1 font-mono">
            <span className="text-[13px] text-faint">open</span>
            <span className="text-base tabular-nums text-muted">
              {formatUsd(trade.size_usd)}
            </span>
          </span>
        )}
      </div>

      <div className="flex flex-col">
        <Row label="Size" highlight={editingSize}>
          {editingSize ? (
            <span className="flex items-center justify-end gap-2">
              {/*
               * Editing shape follows the design: --focus bordered field with
               * a bone caret, on a --sunken row. Save is a bare mono chip in
               * --muted.
               */}
              <label className="flex h-[30px] items-center gap-1 rounded-control border border-focus bg-input px-2.5 shadow-focus">
                <span className="text-[13px] text-muted">$</span>
                <input
                  autoFocus
                  value={size}
                  inputMode="decimal"
                  onChange={(e) => setSize(e.target.value.replace(/[^\d.]/g, ''))}
                  onKeyDown={(e) => e.key === 'Enter' && void saveSize()}
                  className="w-16 bg-transparent font-mono text-[15px] text-ink outline-none"
                />
              </label>
              <button
                type="button"
                onClick={() => void saveSize()}
                className="-my-3 py-3 pl-2 font-mono text-[11px] text-muted"
              >
                save
              </button>
            </span>
          ) : (
            /*
             * At rest the design draws nothing beyond the value, but a bare
             * number gives no signal it is tappable. The same field shape
             * with a --hairline border marks it as an editable field without
             * inventing a new pattern.
             */
            <button
              type="button"
              onClick={() => setEditingSize(true)}
              className="-my-3 flex min-h-[44px] items-center justify-end gap-1 rounded-control border border-hairline bg-input px-3"
              aria-label="Edit size"
            >
              {formatUsd(trade.size_usd)}
            </button>
          )}
        </Row>

        <Row label="Source">{source}</Row>

        <Row label="Entry">
          <span className="whitespace-nowrap">
            {formatMcap(trade.entry_mcap)} · {formatPrice(trade.entry_price)}
            <span className="ml-3 text-faint">{timestamp(trade.entry_at, timeZone)}</span>
          </span>
        </Row>

        <Row label="Exit">
          {isOpen ? (
            <span className="text-faint">open</span>
          ) : (
            <span className="whitespace-nowrap">
              {rugged ? '0' : formatMcap(trade.exit_mcap)} ·{' '}
              {rugged ? '—' : formatPrice(trade.exit_price)}
              <span className="ml-3 text-faint">{timestamp(trade.exit_at, timeZone)}</span>
            </span>
          )}
        </Row>

        <Row label="Held">{formatDuration(holdMins(trade))}</Row>

        {/*
         * Date + timezone offset: the two facts that explain which trading
         * day the trade landed on under a 5am rollover. Absent before, and
         * the reason a manual entry with a hand-typed timestamp used to be
         * a correctness hazard.
         */}
        <Row label="Date">
          <span>
            {formatDate(trade.entry_at, timeZone)}
            {offset && <span className="ml-3 text-faint">{offset}</span>}
          </span>
        </Row>

        {trade.entry_method === 'manual' && (
          <Row label="Method">
            <span className="text-warn">manual</span>
          </Row>
        )}

        <Row label="Note" last tall>
          {/*
           * Textarea, left-aligned, wrapping, auto-growing. The design's own
           * sample note is ~58 characters and wraps to two lines; the old
           * single-line right-aligned input made it unreadable.
           */}
          <textarea
            ref={noteRef}
            value={note}
            placeholder="—"
            rows={1}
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
            className="w-full resize-none bg-transparent text-left font-sans text-sm leading-[1.55] text-ink outline-none placeholder:text-faint"
          />
        </Row>
      </div>
      </div>
    </div>
  );
}
