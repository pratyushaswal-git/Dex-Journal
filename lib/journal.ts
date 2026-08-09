import { pnlUsd, tradeDay } from './metrics';
import type { Trade } from './types';

/**
 * Journal filtering and grouping. Every one of these is a local array
 * operation over the IndexedDB mirror — no query, no network, no spinner.
 * Changing a filter must feel like nothing happened.
 */

export type RangeKey = '7d' | '30d' | '90d' | 'all';
export type StatusFilter = 'all' | 'open' | 'closed';
export type OutcomeFilter = 'all' | 'win' | 'loss';

export type Filters = {
  range: RangeKey;
  chain: string | null;
  sourceId: string | null;
  status: StatusFilter;
  outcome: OutcomeFilter;
  /** A single trading day, set by tapping a bar on the strip. */
  day: string | null;
};

export const DEFAULT_FILTERS: Filters = {
  range: '30d',
  chain: null,
  sourceId: null,
  status: 'all',
  outcome: 'all',
  day: null,
};

const RANGE_DAYS: Record<RangeKey, number | null> = {
  '7d': 7,
  '30d': 30,
  '90d': 90,
  all: null,
};

/* -------------------------------------------------------------------------
   URL round trip — filter state persists in the address bar
------------------------------------------------------------------------- */

export function filtersToParams(filters: Filters): URLSearchParams {
  const params = new URLSearchParams();
  // Only non-defaults are written, so a pristine journal has a clean URL.
  if (filters.range !== DEFAULT_FILTERS.range) params.set('range', filters.range);
  if (filters.chain) params.set('chain', filters.chain);
  if (filters.sourceId) params.set('source', filters.sourceId);
  if (filters.status !== 'all') params.set('status', filters.status);
  if (filters.outcome !== 'all') params.set('outcome', filters.outcome);
  if (filters.day) params.set('day', filters.day);
  return params;
}

export function filtersFromParams(params: URLSearchParams): Filters {
  const range = params.get('range');
  const status = params.get('status');
  const outcome = params.get('outcome');

  return {
    range: range === '7d' || range === '90d' || range === 'all' ? range : '30d',
    chain: params.get('chain'),
    sourceId: params.get('source'),
    status: status === 'open' || status === 'closed' ? status : 'all',
    outcome: outcome === 'win' || outcome === 'loss' ? outcome : 'all',
    day: params.get('day'),
  };
}

export function countActiveFilters(filters: Filters): number {
  let active = 0;
  if (filters.range !== DEFAULT_FILTERS.range) active++;
  if (filters.chain) active++;
  if (filters.sourceId) active++;
  if (filters.status !== 'all') active++;
  if (filters.outcome !== 'all') active++;
  if (filters.day) active++;
  return active;
}

/* -------------------------------------------------------------------------
   Filtering
------------------------------------------------------------------------- */

export function applyFilters(
  trades: Trade[],
  filters: Filters,
  timeZone: string,
  rolloverHour: number,
  now = new Date()
): Trade[] {
  const days = RANGE_DAYS[filters.range];
  const cutoff = days
    ? new Date(now.getTime() - days * 86_400_000).toISOString()
    : null;

  return trades
    .filter((trade) => {
      if (cutoff && trade.entry_at < cutoff) return false;
      if (filters.chain && trade.chain !== filters.chain) return false;
      if (filters.sourceId && trade.source_id !== filters.sourceId) return false;

      if (filters.status === 'open' && trade.status !== 'open') return false;
      // 'closed' means settled — a rugged trade is closed, just badly.
      if (filters.status === 'closed' && trade.status === 'open') return false;

      if (filters.outcome !== 'all') {
        const pnl = pnlUsd(trade);
        if (pnl === null) return false;
        if (filters.outcome === 'win' && pnl <= 0) return false;
        if (filters.outcome === 'loss' && pnl > 0) return false;
      }

      if (
        filters.day &&
        tradeDay(trade.entry_at, timeZone, rolloverHour) !== filters.day
      ) {
        return false;
      }

      return true;
    })
    .sort((a, b) => b.entry_at.localeCompare(a.entry_at));
}

/* -------------------------------------------------------------------------
   Grouping
------------------------------------------------------------------------- */

export type DayGroup = { day: string; trades: Trade[] };

export function groupByDay(
  trades: Trade[],
  timeZone: string,
  rolloverHour: number
): DayGroup[] {
  const groups = new Map<string, Trade[]>();

  for (const trade of trades) {
    const day = tradeDay(trade.entry_at, timeZone, rolloverHour);
    const bucket = groups.get(day);
    if (bucket) bucket.push(trade);
    else groups.set(day, [trade]);
  }

  return [...groups.entries()]
    .map(([day, dayTrades]) => ({ day, trades: dayTrades }))
    .sort((a, b) => b.day.localeCompare(a.day));
}

export type DayPnl = { day: string; pnl: number; count: number };

/**
 * The last N trading days, oldest first, including days with no trades —
 * a gap in the strip is information, so empty days keep their column.
 */
export function dailyPnl(
  trades: Trade[],
  timeZone: string,
  rolloverHour: number,
  days = 30,
  now = new Date()
): DayPnl[] {
  const totals = new Map<string, { pnl: number; count: number }>();

  for (const trade of trades) {
    const day = tradeDay(trade.entry_at, timeZone, rolloverHour);
    const pnl = pnlUsd(trade) ?? 0;
    const entry = totals.get(day) ?? { pnl: 0, count: 0 };
    entry.pnl += pnl;
    entry.count += 1;
    totals.set(day, entry);
  }

  const result: DayPnl[] = [];
  for (let offset = days - 1; offset >= 0; offset--) {
    const date = new Date(now.getTime() - offset * 86_400_000);
    const day = tradeDay(date.toISOString(), timeZone, rolloverHour);
    const entry = totals.get(day);
    result.push({ day, pnl: entry?.pnl ?? 0, count: entry?.count ?? 0 });
  }

  return result;
}

/** `Fri 07 Aug` — the day-group heading. */
export function formatDayHeading(day: string): string {
  // `day` is YYYY-MM-DD; parse as UTC noon so no timezone can shift the date.
  const date = new Date(`${day}T12:00:00Z`);
  // Reassemble from parts so no locale can slip a comma in — .replace(',','')
  // is locale-fragile in ways I do not want to discover later.
  const parts = new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    timeZone: 'UTC',
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '';
  return `${get('weekday')} ${get('day')} ${get('month')}`;
}
