import type { Trade } from './types';

/**
 * THE derived-math implementation. Nothing recomputes these anywhere else.
 *
 * A mirrored SQL view (trade_stats) exists for ad-hoc queries in the Supabase
 * dashboard, but it is not on the runtime path and no screen reads from it.
 * Two implementations of the same formula is how the journal total ends up
 * disagreeing with the insights total.
 */

/**
 * P&L uses the price ratio, not mcap. For fixed-supply memecoins these are
 * identical, but price stays honest if supply ever changes. Mcap is what the
 * interface displays; price is what the math uses.
 */
export function returnPct(trade: Trade): number | null {
  if (trade.status === 'rugged') return -1;
  if (trade.status !== 'closed' || !trade.exit_price || !trade.entry_price) return null;
  return trade.exit_price / trade.entry_price - 1;
}

export function pnlUsd(trade: Trade): number | null {
  if (trade.status === 'rugged') return -trade.size_usd;
  const pct = returnPct(trade);
  return pct === null ? null : trade.size_usd * pct;
}

/** 0 for a rugged trade. The interface still shows −1.00x — see format.ts. */
export function multiple(trade: Trade): number | null {
  if (trade.status === 'rugged') return 0;
  if (trade.status !== 'closed' || !trade.exit_price || !trade.entry_price) return null;
  return trade.exit_price / trade.entry_price;
}

/**
 * Backfill only: derive an exit price from the mcap ratio.
 *
 * DexScreener has no historical prices, so a past exit price cannot be looked
 * up — the user only knows the market cap they sold at. For fixed-supply
 * memecoins the price ratio and the mcap ratio are identical, so this recovers
 * a real `exit_price` and every other formula stays untouched. Nothing
 * downstream needs to know the trade was backfilled.
 *
 * This is the one place mcap feeds the math rather than the display.
 */
export function backfillExitPrice(
  entryPrice: number,
  entryMcap: number,
  exitMcap: number
): number | null {
  if (!(entryPrice > 0) || !(entryMcap > 0) || !(exitMcap >= 0)) return null;
  return entryPrice * (exitMcap / entryMcap);
}

/** Unrealised multiple for an open position, against a live price. */
export function liveMultiple(trade: Trade, livePrice: number): number | null {
  if (!trade.entry_price || !Number.isFinite(livePrice)) return null;
  return livePrice / trade.entry_price;
}

export function holdMins(trade: Trade, now = Date.now()): number | null {
  const start = new Date(trade.entry_at).getTime();
  const end = trade.exit_at ? new Date(trade.exit_at).getTime() : now;
  if (!Number.isFinite(start)) return null;
  return (end - start) / 60_000;
}

/**
 * Intl does timezone conversion natively and correctly, including DST, so
 * date-fns-tz earned no place in the bundle — it cost ~30KB gzipped on the log
 * screen for these two functions.
 *
 * Formatters are memoised because constructing one is expensive and these run
 * per-trade across the whole dataset on every insights render.
 */
const dayFormatters = new Map<string, Intl.DateTimeFormat>();
const hourFormatters = new Map<string, Intl.DateTimeFormat>();

function dayFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = dayFormatters.get(timeZone);
  if (!formatter) {
    // en-CA renders as YYYY-MM-DD, which sorts lexicographically.
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    dayFormatters.set(timeZone, formatter);
  }
  return formatter;
}

function hourFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = hourFormatters.get(timeZone);
  if (!formatter) {
    // hourCycle h23 so midnight is 0, not 24.
    formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      hourCycle: 'h23',
    });
    hourFormatters.set(timeZone, formatter);
  }
  return formatter;
}

/**
 * The trading day rolls at 5am local, so a 1:30am close belongs to the
 * previous day. Timezone and rollover come from settings, never hardcoded.
 */
export function tradeDay(iso: string, timeZone: string, rolloverHour: number): string {
  const shifted = new Date(new Date(iso).getTime() - rolloverHour * 3_600_000);
  return dayFormatter(timeZone).format(shifted);
}

export function entryHour(iso: string, timeZone: string): number {
  return Number(hourFormatter(timeZone).format(new Date(iso)));
}

/* -------------------------------------------------------------------------
   Aggregates — the header strip, the journal summary bar, insights overview
------------------------------------------------------------------------- */

export type Summary = {
  count: number;
  openCount: number;
  deployedUsd: number;
  netPnl: number;
  winRate: number | null;
  avgMultiple: number | null;
};

export function summarise(trades: Trade[]): Summary {
  const open = trades.filter((t) => t.status === 'open');
  const settled = trades.filter((t) => t.status === 'closed' || t.status === 'rugged');

  const pnls = settled.map(pnlUsd).filter((v): v is number => v !== null);
  const multiples = settled.map(multiple).filter((v): v is number => v !== null);

  return {
    count: trades.length,
    openCount: open.length,
    deployedUsd: open.reduce((sum, t) => sum + t.size_usd, 0),
    netPnl: pnls.reduce((sum, v) => sum + v, 0),
    // A win rate over zero settled trades is not 0% — it is unknown.
    winRate: settled.length ? pnls.filter((v) => v > 0).length / settled.length : null,
    avgMultiple: multiples.length
      ? multiples.reduce((sum, v) => sum + v, 0) / multiples.length
      : null,
  };
}

/** Trades belonging to the current trading day, rollover applied. */
export function todaysTrades(
  trades: Trade[],
  timeZone: string,
  rolloverHour: number,
  now = new Date()
): Trade[] {
  const today = tradeDay(now.toISOString(), timeZone, rolloverHour);
  return trades.filter((t) => tradeDay(t.entry_at, timeZone, rolloverHour) === today);
}

/**
 * True once an open position has survived the day rollover. Same-day closing
 * is the norm, so an overnight position is worth noticing.
 */
export function isOvernight(
  trade: Trade,
  timeZone: string,
  rolloverHour: number,
  now = new Date()
): boolean {
  if (trade.status !== 'open') return false;
  return (
    tradeDay(trade.entry_at, timeZone, rolloverHour) !==
    tradeDay(now.toISOString(), timeZone, rolloverHour)
  );
}
