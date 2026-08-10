'use client';

import { useMemo, useState } from 'react';
import clsx from 'clsx';
import { Multiple } from '@/components/Multiple';
import { parseAddress } from '@/lib/address';
import { formatUsd, tzOffset } from '@/lib/format';
import { useSettings } from '@/lib/settings';
import { backfillExitPrice } from '@/lib/metrics';
import { useTradeMutations } from '@/lib/resources';
import type { Source, Trade } from '@/lib/types';

/**
 * Manual / backfill mode.
 *
 * DexScreener has no historical price data, so a past trade cannot be looked
 * up — entry mcap, exit mcap and both timestamps get typed by hand. Sets
 * entry_method = 'manual' so hand-typed timestamps can be excluded from
 * time-of-day analysis, where they would be noise.
 *
 * Leaving the exit fields blank saves the trade as still open.
 */

const CHAINS = ['solana', 'bsc', 'base', 'ethereum', 'arbitrum', 'polygon'] as const;

/** datetime-local wants `YYYY-MM-DDTHH:mm` in local time, not an ISO string. */
function toLocalInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function Row({
  label,
  children,
  active = false,
  last = false,
}: {
  label: string;
  children: React.ReactNode;
  active?: boolean;
  last?: boolean;
}) {
  return (
    <div
      className={clsx(
        'grid h-row-backfill grid-cols-[112px_1fr] items-center',
        !last && 'border-b border-rule',
        active && 'bg-sunken'
      )}
    >
      <span
        className={clsx(
          'pl-gutter text-[11px] uppercase tracking-[0.08em] md:pl-0',
          active ? 'text-muted' : 'text-faint'
        )}
      >
        {label}
      </span>
      <span className="pr-gutter md:pr-0">{children}</span>
    </div>
  );
}

/*
 * The design left-aligns values in the 1fr column immediately after the 112px
 * label; right-alignment flung every value ~180px from its label on a phone.
 * Where a row also has a right-side secondary (chain on the Token row), that
 * row does its own justify-between.
 */
const fieldClass =
  'w-full bg-transparent font-mono text-[15px] tabular-nums text-ink outline-none placeholder:text-faint';

export function ManualEntry({
  sources,
  initialAddress,
  onCancel,
  onSaved,
}: {
  sources: Source[];
  initialAddress?: string;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const settings = useSettings();
  const offset = tzOffset(settings.timezone);

  const [address, setAddress] = useState(initialAddress ?? '');
  const [symbol, setSymbol] = useState('');
  const [chain, setChain] = useState<string>(
    initialAddress && parseAddress(initialAddress)?.kind === 'evm' ? 'bsc' : 'solana'
  );
  const [entryMcap, setEntryMcap] = useState('');
  const [entryPrice, setEntryPrice] = useState('');
  const [size, setSize] = useState('');
  const [enteredAt, setEnteredAt] = useState(toLocalInput(new Date()));
  const [sourceId, setSourceId] = useState(
    sources.find((s) => s.kind === 'self')?.id ?? sources[0]?.id ?? ''
  );

  const [exitMcap, setExitMcap] = useState('');
  const [exitedAt, setExitedAt] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { create: createTrade } = useTradeMutations();

  const numbers = useMemo(() => {
    const em = Number(entryMcap);
    const ep = Number(entryPrice);
    const sz = Number(size);
    const xm = exitMcap.trim() === '' ? null : Number(exitMcap);

    return {
      entryMcap: Number.isFinite(em) && em > 0 ? em : null,
      entryPrice: Number.isFinite(ep) && ep > 0 ? ep : null,
      size: Number.isFinite(sz) && sz > 0 ? sz : null,
      exitMcap: xm !== null && Number.isFinite(xm) && xm >= 0 ? xm : null,
    };
  }, [entryMcap, entryPrice, size, exitMcap]);

  const closing = numbers.exitMcap !== null && exitedAt.trim() !== '';
  const rugged = closing && numbers.exitMcap === 0;

  // The derivation lives in metrics.ts — that file is the single
  // implementation and this screen must not become a second one.
  const derived = useMemo(() => {
    if (!closing || !numbers.entryMcap || !numbers.entryPrice) return null;

    const exitPrice = backfillExitPrice(
      numbers.entryPrice,
      numbers.entryMcap,
      numbers.exitMcap as number
    );
    if (exitPrice === null) return null;

    const ratio = exitPrice / numbers.entryPrice;
    return {
      exitPrice,
      multiple: ratio,
      pnl: numbers.size === null ? null : numbers.size * (ratio - 1),
    };
  }, [closing, numbers]);

  const valid =
    !!address.trim() &&
    !!symbol.trim() &&
    numbers.entryMcap !== null &&
    numbers.entryPrice !== null &&
    numbers.size !== null &&
    !!enteredAt &&
    !!sourceId;

  const save = async () => {
    if (!valid || saving) return;
    setSaving(true);
    setError(null);

    const now = new Date().toISOString();
    const entryAt = new Date(enteredAt).toISOString();

    const trade: Trade = {
      id: crypto.randomUUID(),
      contract_address: address.trim(),
      chain,
      pair_address: null,
      dex: null,
      symbol: symbol.trim(),
      token_name: null,
      entry_at: entryAt,
      entry_mcap: numbers.entryMcap as number,
      entry_price: numbers.entryPrice as number,
      entry_liquidity: null,
      size_usd: numbers.size as number,
      exit_at: closing ? new Date(exitedAt).toISOString() : null,
      exit_mcap: closing ? (numbers.exitMcap as number) : null,
      exit_price: derived ? derived.exitPrice : null,
      status: closing ? (rugged ? 'rugged' : 'closed') : 'open',
      entry_method: 'manual',
      source_id: sourceId,
      note: note.trim() || null,
      updated_at: now,
      deleted_at: null,
      created_at: now,
    };

    try {
      await createTrade(trade);
      navigator.vibrate?.(15);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-page">
      <header className="flex items-center justify-between border-b border-hairline px-gutter pb-3 pt-6 md:px-7">
        <span className="flex flex-col gap-[3px]">
          <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-warn">
            backfill mode
          </span>
          <span className="text-xl font-semibold tracking-[-0.015em]">Past trade</span>
        </span>
        <button type="button" onClick={onCancel} className="-my-3 -mr-3 py-3 pl-3 pr-3 text-sm text-muted">
          Cancel
        </button>
      </header>

      {/* Desktop caps the column so the 112px labels don't strand their
          values on the far side of a 1280px screen. */}
      <div className="flex flex-1 flex-col overflow-y-auto md:max-w-[560px] md:px-7">
        {/*
         * Chain folds into the Token row as a right-hand secondary, matching
         * the design's `GIGA … Solana`. It stays a real <select> — just
         * without the row of its own that the code used to add.
         */}
        <Row label="Token">
          <span className="flex items-center justify-between gap-3">
            <input
              value={symbol}
              onChange={(e) => setSymbol(e.target.value.toUpperCase())}
              placeholder="TICKER"
              className={clsx(fieldClass, 'flex-1')}
            />
            <select
              value={chain}
              onChange={(e) => setChain(e.target.value)}
              aria-label="Chain"
              className="bg-transparent text-right font-mono text-[13px] text-faint outline-none"
            >
              {CHAINS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </span>
        </Row>

        <Row label="Address">
          <input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="contract address"
            spellCheck={false}
            className={clsx(fieldClass, 'text-[13px] text-muted')}
          />
        </Row>

        <Row label="Entry mcap" active={!entryMcap}>
          <input
            value={entryMcap}
            onChange={(e) => setEntryMcap(e.target.value)}
            inputMode="decimal"
            placeholder="88000"
            className={fieldClass}
          />
        </Row>

        <Row label="Entry price">
          <input
            value={entryPrice}
            onChange={(e) => setEntryPrice(e.target.value)}
            inputMode="decimal"
            placeholder="0.0000880"
            className={fieldClass}
          />
        </Row>

        <Row label="Size">
          <input
            value={size}
            onChange={(e) => setSize(e.target.value.replace(/[^\d.]/g, ''))}
            inputMode="decimal"
            placeholder="100"
            className={fieldClass}
          />
        </Row>

        {/*
         * Design shows the timezone offset in --faint on the right of this
         * row. Omitting it was a correctness hazard: hand-typed timestamps
         * feed the 5am rollover, and without saying which zone they are in
         * a trade could land on the wrong trading day.
         */}
        <Row label="Entered">
          <span className="flex items-center justify-between gap-3">
            <input
              type="datetime-local"
              value={enteredAt}
              onChange={(e) => setEnteredAt(e.target.value)}
              className={clsx(fieldClass, 'flex-1')}
            />
            {offset && (
              <span className="font-mono text-[13px] text-faint">{offset}</span>
            )}
          </span>
        </Row>

        <Row label="Source" last>
          <select
            value={sourceId}
            onChange={(e) => setSourceId(e.target.value)}
            className={clsx(fieldClass, 'appearance-none font-sans text-sm')}
          >
            {sources.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Row>

        <div className="flex items-center justify-between px-gutter pb-2.5 pt-4">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-faint">
            Exit · optional
          </span>
          <span className="font-mono text-[10px] text-faint">
            leave blank to keep open
          </span>
        </div>

        <div className="border-t border-rule">
          <Row label="Exit mcap">
            <span className="flex items-center justify-end gap-3">
              <input
                value={exitMcap}
                onChange={(e) => setExitMcap(e.target.value)}
                inputMode="decimal"
                placeholder="—"
                className={fieldClass}
              />
              {rugged && <span className="shrink-0 text-xs text-loss">rugged</span>}
            </span>
          </Row>

          <Row label="Exited">
            <input
              type="datetime-local"
              value={exitedAt}
              onChange={(e) => setExitedAt(e.target.value)}
              className={fieldClass}
            />
          </Row>

          <Row label="Note" last>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="optional"
              className={clsx(fieldClass, 'font-sans text-sm')}
            />
          </Row>
        </div>
      </div>

      <div className="flex flex-col gap-2.5 border-t border-hairline px-gutter py-3.5 md:max-w-[560px] md:px-7">
        <div className="flex items-baseline justify-between">
          <span className="text-[11px] uppercase tracking-[0.1em] text-faint">
            Computes to
          </span>
          {derived ? (
            <span className="flex items-baseline gap-3.5">
              <Multiple value={derived.multiple} size="compute" rugged={rugged} />
              <span
                className={clsx(
                  'font-mono text-[15px] tabular-nums',
                  (derived.pnl ?? 0) >= 0 ? 'text-win' : 'text-loss'
                )}
              >
                {formatUsd(derived.pnl, { signed: true })}
              </span>
            </span>
          ) : (
            <span className="font-mono text-[13px] text-faint">
              {closing ? 'needs entry mcap and price' : 'saves as open'}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={save}
          disabled={!valid || saving}
          className="h-btn rounded-control bg-cta-bg text-[15px] font-semibold text-cta-ink active:bg-cta-press disabled:bg-input disabled:text-faint"
        >
          Save past trade
        </button>

        {error && (
          <p className="text-center font-mono text-[11px] text-loss">{error}</p>
        )}
      </div>
    </div>
  );
}
