'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { resolveMany, type ResolvedToken } from './dexscreener';

/**
 * One batched DexScreener request every 30s, covering every open position and
 * watchlist entry together.
 *
 * The tokens endpoint takes 30 addresses per call and the limit is 300
 * req/min, so this uses 2 of them. Polling pauses when the tab is hidden and
 * refetches immediately on focus — a poll running against a backgrounded app
 * spends rate limit on numbers nobody is looking at.
 *
 * Closed trades are never polled. They don't change.
 */

const POLL_INTERVAL_MS = 30_000;

export type PriceMap = Map<string, ResolvedToken>;

export function usePrices(addresses: string[]): PriceMap {
  const [prices, setPrices] = useState<PriceMap>(() => new Map());

  // Addresses arrive as a fresh array each render; key on content so the
  // effect doesn't restart the interval on every parent update.
  const key = useMemo(
    () => [...new Set(addresses.map((a) => a.toLowerCase()))].sort().join(','),
    [addresses]
  );

  const latest = useRef(addresses);
  latest.current = addresses;

  useEffect(() => {
    if (!key) {
      setPrices(new Map());
      return;
    }

    let cancelled = false;
    const controller = new AbortController();

    const poll = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const resolved = await resolveMany(latest.current, controller.signal);
        if (!cancelled) setPrices(resolved);
      } catch {
        // A failed poll is not an error state — the previous prices stand and
        // the next tick tries again.
      }
    };

    void poll();
    const timer = setInterval(poll, POLL_INTERVAL_MS);

    const onVisible = () => {
      if (document.visibilityState === 'visible') void poll();
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      cancelled = true;
      controller.abort();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [key]);

  return prices;
}
