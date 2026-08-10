'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { parseAddress, truncateAddress } from '@/lib/address';
import { type ResolvedToken } from '@/lib/dexscreener';
import { prime, takePrimed, watchClipboard } from '@/lib/clipboard';
import { cacheToken } from '@/lib/tokenCache';
import { useTradeMutations } from '@/lib/resources';
import { formatDuration, formatMcap, formatUsd } from '@/lib/format';
import { holdMins, liveMultiple } from '@/lib/metrics';
import { Multiple } from '@/components/Multiple';
import { NoPairCard, TokenCard, TokenCardSkeleton } from '@/components/TokenCard';
import type { Source, Trade } from '@/lib/types';

/**
 * The log form. Six states: idle · resolving · resolved · not found ·
 * duplicate · manual.
 *
 * No transitions anywhere in here — the design is explicit that the log form
 * carries none. Speed is the product.
 */

type FormState =
  | { kind: 'idle' }
  /** Clipboard unavailable or empty — type or paste by hand instead. */
  | { kind: 'typing' }
  | { kind: 'resolving'; address: string }
  | { kind: 'resolved'; token: ResolvedToken }
  | { kind: 'no_pair'; address: string; checkedAt: string }
  | { kind: 'error'; address: string; message: string };

type Props = {
  sources: Source[];
  sizePresets: number[];
  /** An already-open position on the same CA, if there is one. */
  findOpenPosition: (contractAddress: string) => Trade | undefined;
  /** Fires when the form leaves idle, so the page can yield vertical space. */
  onActiveChange?: (active: boolean) => void;
  /** Opens backfill mode, carrying the address across if there is one. */
  onManual?: (address?: string) => void;
  /** Resolved on mount — set by the watchlist's "Log trade". */
  initialAddress?: string | null;
  onAddToWatchlist?: (address: string) => void;
  /**
   * The live price map from usePrices; used by the duplicate banner to show a
   * running multiple on the already-open position. Optional so a caller that
   * has no positions to poll (nothing) can omit it.
   */
  livePrice?: (contractAddress: string) => number | undefined;
  /** Desktop lays size and the actions out in rows rather than stacks. */
  layout?: 'mobile' | 'desktop';
};

export function QuickLogForm({
  sources,
  sizePresets,
  findOpenPosition,
  onActiveChange,
  onManual,
  initialAddress,
  onAddToWatchlist,
  livePrice,
  layout = 'mobile',
}: Props) {
  const desktop = layout === 'desktop';
  const [state, setState] = useState<FormState>({ kind: 'idle' });
  const [size, setSize] = useState<number | null>(sizePresets[0] ?? null);
  const [sourceId, setSourceId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const { create: createTrade } = useTradeMutations();
  /** Guards against a slow earlier lookup overwriting a newer one. */
  const sequence = useRef(0);

  useEffect(() => {
    onActiveChange?.(state.kind !== 'idle');
  }, [state.kind, onActiveChange]);

  const selfSource = sources.find((s) => s.kind === 'self');
  const activeSourceId = sourceId ?? selfSource?.id ?? sources[0]?.id ?? null;

  const resolve = useCallback(async (raw: string) => {
    const parsed = parseAddress(raw);

    if (!parsed) {
      setState({ kind: 'error', address: raw, message: 'Not a contract address' });
      return;
    }

    const ticket = ++sequence.current;

    // If the clipboard watcher already primed this address on focus, the
    // response is in memory and this resolves within the frame — no skeleton.
    const alreadyPrimed = takePrimed(parsed.address);
    if (!alreadyPrimed) setState({ kind: 'resolving', address: parsed.address });

    const result = await (alreadyPrimed ?? prime(parsed.address));

    // A newer paste won the race; drop this one.
    if (ticket !== sequence.current) return;

    if (result.status === 'ok') {
      setState({ kind: 'resolved', token: result.token });
      // Immutable metadata, cached for the session — a repeat trade on this
      // token in the same tab fetches price only.
      cacheToken({
        contract_address: result.token.contractAddress,
        chain: result.token.chain,
        symbol: result.token.symbol,
        token_name: result.token.tokenName,
        pair_address: result.token.pairAddress,
        dex: result.token.dex,
        cached_at: new Date().toISOString(),
      });
    } else if (result.status === 'no_pair') {
      setState({
        kind: 'no_pair',
        address: parsed.address,
        checkedAt: new Date().toLocaleTimeString('en-GB', { hour12: false }),
      });
    } else {
      setState({ kind: 'error', address: parsed.address, message: result.message });
    }
  }, []);

  const readClipboard = useCallback(async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) {
        void resolve(text);
        return;
      }
    } catch {
      // Permission denied, or no clipboard API at all.
    }
    // Degrade to a field rather than a dialog: the tap already happened, and
    // a blocking prompt would cost more time than typing does.
    setState({ kind: 'typing' });
  }, [resolve]);

  const clear = useCallback(() => {
    sequence.current++;
    setState({ kind: 'idle' });
  }, []);

  // Prime on focus, so the fetch is already in flight before the thumb lands.
  useEffect(() => watchClipboard(), []);

  // Arriving from the watchlist's "Log trade" — resolve straight away.
  useEffect(() => {
    if (initialAddress) void resolve(initialAddress);
  }, [initialAddress, resolve]);

  const logEntry = useCallback(async () => {
    if (state.kind !== 'resolved' || !size || !activeSourceId || saving) return;

    const token = state.token;
    const now = new Date().toISOString();

    const trade: Trade = {
      id: crypto.randomUUID(),
      contract_address: token.contractAddress,
      chain: token.chain,
      pair_address: token.pairAddress,
      dex: token.dex,
      symbol: token.symbol,
      token_name: token.tokenName,
      entry_at: now,
      // entry_mcap is NOT NULL in the schema; 0 stands for "not reported" and
      // formatMcap renders it as a dash. Price is what the P&L uses.
      entry_mcap: token.mcap ?? 0,
      entry_price: token.price,
      entry_liquidity: token.liquidity,
      size_usd: size,
      exit_at: null,
      exit_mcap: null,
      exit_price: null,
      status: 'open',
      entry_method: 'live',
      source_id: activeSourceId,
      note: null,
      updated_at: now,
      deleted_at: null,
      created_at: now,
    };

    setSaving(true);
    setSaveError(null);

    // Optimistic: the row appears in every screen's SWR cache in this frame;
    // if the server rejects it, it rolls back and the error surfaces here.
    try {
      await createTrade(trade);
      navigator.vibrate?.(15);
      setState({ kind: 'idle' });
      setSize(sizePresets[0] ?? null);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Could not save');
    } finally {
      setSaving(false);
    }
  }, [state, size, activeSourceId, saving, sizePresets, createTrade]);

  const duplicate =
    state.kind === 'resolved' ? findOpenPosition(state.token.contractAddress) : undefined;

  const canLog = state.kind === 'resolved' && !!size && !!activeSourceId && !saving;

  return (
    <div className="flex flex-col gap-3.5">
      {/* ---- paste target ---- */}
      {state.kind === 'idle' ? (
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={readClipboard}
            className="h-row w-full rounded-field border border-dashed border-edge bg-sunken text-[15px] font-medium"
          >
            Paste contract address
          </button>
          <p className="text-center font-mono text-[10px] tracking-[0.04em] text-faint">
            reads clipboard
          </p>
          {/*
           * Design draws this as the tail of a 10px caption; in practice it
           * reads as unclickable — even at 44px, and even with a press state.
           * Real bordered pill in mono, at slightly larger 12px so it stops
           * disappearing on a phone in daylight. Session 19 arrived at the
           * same conclusion (bordered pill); Session 21 tried removing the
           * border and the user reported it back as unclickable. This is the
           * settled answer: it looks like a control because it needs to be
           * one, and the palette rule holds (neutral border, muted text).
           */}
          <button
            type="button"
            onClick={() => onManual?.()}
            className="mx-auto flex h-chip items-center rounded-control border border-hairline bg-surface px-6 font-mono text-xs tracking-[0.04em] text-muted active:bg-sunken active:text-ink"
          >
            manual entry ↓
          </button>
        </div>
      ) : state.kind === 'typing' ? (
        <input
          autoFocus
          type="text"
          spellCheck={false}
          autoComplete="off"
          placeholder="Paste contract address"
          aria-label="Contract address"
          onChange={(event) => {
            const value = event.target.value.trim();
            // Resolve as soon as it parses — pasting is one event, and waiting
            // for a submit tap would cost a second for nothing.
            if (parseAddress(value)) void resolve(value);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setState({ kind: 'idle' });
          }}
          className="h-row w-full rounded-field border border-hairline bg-surface px-4 font-mono text-[13px] text-ink outline-none placeholder:text-faint focus:border-focus focus:shadow-focus"
        />
      ) : state.kind === 'resolving' || state.kind === 'no_pair' ? (
        /*
         * The design's Resolved frame starts at the token card — no address
         * row above it. The row belongs to Resolving and Not-found, where the
         * `resolving` / `no pair` labels live. Resolved's `clear` moves under
         * the CTA below.
         */
        <div
          className={clsx(
            'flex h-row items-center justify-between rounded-field border bg-surface px-4 font-mono text-[13px] text-muted',
            state.kind === 'no_pair' ? 'border-warn-edge' : 'border-hairline'
          )}
        >
          <span>{truncateAddress(state.address)}</span>
          {state.kind === 'resolving' ? (
            <span className="text-[11px] text-faint">resolving</span>
          ) : (
            <span className="text-[11px] text-warn">no pair</span>
          )}
        </div>
      ) : null}

      {/*
       * Duplicate warning: warn, never block. The design's three facts on
       * two lines — hold time, entry size + mcap + source — plus the running
       * multiple on the right, so "your existing position is up 2.29x" is
       * shown, not hidden. Not built: `Add to the open position instead`,
       * which is averaging-in.
       */}
      {duplicate && (() => {
        const price = livePrice?.(duplicate.contract_address);
        const running = price ? liveMultiple(duplicate, price) : null;
        const openSource = sources.find((s) => s.id === duplicate.source_id)?.name;
        return (
          <div className="flex items-center justify-between rounded-r-field border border-l-2 border-hairline border-l-warn bg-surface px-4 py-3.5">
            <span className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold">
                Already open · {formatDuration(holdMins(duplicate))}
              </span>
              <span className="font-mono text-[11px] tabular-nums text-muted">
                {formatUsd(duplicate.size_usd)} at {formatMcap(duplicate.entry_mcap)}
                {openSource ? ` · ${openSource}` : ''}
              </span>
            </span>
            {running !== null && <Multiple value={running} size="row" />}
          </div>
        );
      })()}

      {/* ---- token card ---- */}
      {state.kind === 'resolving' && (
        <>
          <TokenCardSkeleton />
          {/*
           * The design's Resolving state draws 40%-opacity placeholders for
           * the size input (52px) and the CTA (46px) — otherwise the form
           * jumps ~210px up the screen the moment the token resolves. Static,
           * as the token card's own skeleton is.
           */}
          <div aria-hidden className="flex flex-col gap-2.5 opacity-40">
            <div className="h-row rounded-field border border-input bg-surface" />
            <div className="h-btn rounded-control bg-input" />
          </div>
        </>
      )}
      {state.kind === 'resolved' && <TokenCard token={state.token} />}
      {state.kind === 'no_pair' && (
        <NoPairCard address={state.address} checkedAt={state.checkedAt} />
      )}
      {state.kind === 'error' && (
        <div className="rounded-card border border-warn-edge bg-surface p-4 text-[13px] text-muted">
          {state.message}
        </div>
      )}

      {/* ---- size + source + CTA, only once there is something to log ---- */}
      {state.kind === 'resolved' && (
        <>
          <div className="flex flex-col gap-[9px]">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-[0.12em] text-faint">Size</span>
              <span className="font-mono text-[10px] text-faint">USD</span>
            </div>

            <div className={clsx(desktop && 'flex gap-2')}>
              <label
                className={clsx(
                  'flex items-center gap-1.5 rounded-field border border-hairline bg-input font-mono tabular-nums focus-within:border-focus focus-within:shadow-focus',
                  desktop ? 'h-btn w-[140px] shrink-0 rounded-control px-3.5' : 'h-row px-4'
                )}
              >
                <span className={desktop ? 'text-[17px] text-muted' : 'text-[19px] text-muted'}>$</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={size ?? ''}
                  onChange={(event) => {
                    const digits = event.target.value.replace(/\D/g, '');
                    setSize(digits ? Number(digits) : null);
                  }}
                  aria-label="Size in USD"
                  className={clsx(
                    'w-full bg-transparent text-ink outline-none',
                    desktop ? 'text-[17px]' : 'text-[19px]'
                  )}
                />
              </label>

            <div className={clsx('grid grid-cols-4 gap-2', desktop ? 'flex-1' : 'mt-[9px]')}>
              {sizePresets.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setSize(preset)}
                  className={clsx(
                    'rounded-control border font-mono text-sm',
                    desktop ? 'h-btn' : 'h-chip',
                    size === preset
                      ? 'border-edge-strong bg-hairline text-ink'
                      : 'border-hairline bg-surface text-muted'
                  )}
                >
                  ${preset}
                </button>
              ))}
            </div>
            </div>
          </div>

          <div className="flex flex-col gap-[9px]">
            <span className="text-[10px] uppercase tracking-[0.12em] text-faint">Source</span>
            <div className="flex gap-2 overflow-x-auto">
              {sources.map((source) => (
                <button
                  key={source.id}
                  type="button"
                  onClick={() => setSourceId(source.id)}
                  className={clsx(
                    'h-chip shrink-0 whitespace-nowrap rounded-control border px-4 text-sm',
                    activeSourceId === source.id
                      ? 'border-edge-strong bg-hairline font-medium text-ink'
                      : 'border-hairline bg-surface text-muted'
                  )}
                >
                  {source.name}
                </button>
              ))}
            </div>
          </div>

          <div className={clsx(desktop && 'flex items-center gap-2.5 pt-1.5')}>
            <button
              type="button"
              onClick={logEntry}
              disabled={!canLog}
              className={clsx(
                'h-btn rounded-control bg-cta-bg text-[15px] font-semibold text-cta-ink active:bg-cta-press disabled:bg-input disabled:text-faint',
                desktop ? 'w-[200px] shrink-0' : 'w-full'
              )}
            >
              {duplicate ? 'Log second entry' : 'Log entry'}
            </button>

            {desktop && (
              <>
                <button
                  type="button"
                  onClick={() => onManual?.()}
                  className="h-btn rounded-control border border-hairline bg-input px-[18px] text-[15px] font-medium"
                >
                  Manual entry
                </button>
                <span className="ml-auto font-mono text-[11px] text-faint">⌘⏎</span>
              </>
            )}
          </div>

          {saveError && (
            <p className="text-center font-mono text-[11px] text-loss">
              {saveError}
            </p>
          )}

          {/*
           * Resolved dropped the address row above the token card, so `clear`
           * lives here now — same shape as `Add to watchlist instead` on the
           * no-pair state below, unambiguously a control, thumb-reachable.
           * Mobile only: desktop's second column is not this constrained.
           */}
          {!desktop && (
            <button
              type="button"
              onClick={clear}
              className="h-chip text-sm text-muted active:text-ink"
            >
              clear
            </button>
          )}
        </>
      )}

      {state.kind === 'no_pair' && (
        <div className="flex flex-col gap-[9px]">
          <button
            type="button"
            onClick={() => onManual?.(state.address)}
            className="h-btn rounded-control bg-cta-bg text-[15px] font-semibold text-cta-ink active:bg-cta-press"
          >
            Enter manually
          </button>
          <button
            type="button"
            onClick={() => void resolve(state.address)}
            className="h-btn rounded-control border border-hairline bg-input text-[15px] font-medium"
          >
            Retry lookup
          </button>
          {/* The quiet third option — a token with no pool yet is exactly the
              kind of thing worth watching rather than logging. */}
          <button
            type="button"
            onClick={() => {
              onAddToWatchlist?.(state.address);
              clear();
            }}
            className="h-chip text-sm text-muted"
          >
            Add to watchlist instead
          </button>
        </div>
      )}
    </div>
  );
}
