/**
 * Display formatting. The one place these rules live.
 *
 * Every figure renders in IBM Plex Mono with tabular-nums, so vertical lists
 * align on the decimal.
 */

/** True minus, never a hyphen. */
export const MINUS = '−';

/** Abbreviated, no decimals under 1M: 214K · 1.2M · 41.8M */
export function formatMcap(value: number | null | undefined): string {
  // Null means DexScreener reported neither marketCap nor fdv — show a dash
  // rather than a market cap that is confidently wrong.
  if (value == null || !Number.isFinite(value)) return '—';
  if (value <= 0) return '—';

  const abs = Math.abs(value);
  if (abs >= 1e9) return `${(value / 1e9).toFixed(1)}B`;
  if (abs >= 1e6) return `${(value / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `${Math.round(value / 1e3)}K`;
  return String(Math.round(value));
}

/**
 * Full significant digits: $0.000214 · $0.0000880 · $1.4200
 *
 * At or above $1, four decimal places. Below it, three significant digits —
 * memecoin prices carry a long run of leading zeros and a fixed decimal count
 * would round most of them to nothing.
 */
export function formatPrice(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  if (value >= 1) return `$${value.toFixed(4)}`;
  if (value <= 0) return '$0';

  const decimals = Math.max(0, -Math.floor(Math.log10(value)) + 2);
  return `$${value.toFixed(Math.min(decimals, 20))}`;
}

/** USD, no decimals: $250 · +$412 · −$100 · +$1,349 */
export function formatUsd(
  value: number | null | undefined,
  { signed = false }: { signed?: boolean } = {}
): string {
  if (value == null || !Number.isFinite(value)) return '—';

  const rounded = Math.round(value);
  const magnitude = Math.abs(rounded).toLocaleString('en-US');

  if (!signed) return `${rounded < 0 ? MINUS : ''}$${magnitude}`;
  return `${rounded < 0 ? MINUS : '+'}$${magnitude}`;
}

/**
 * The text form of a multiple. The <Multiple> component renders the split
 * version; this exists for aria labels and anywhere plain text is needed.
 *
 * Rugged is always −1.00x — the return expressed as a multiple. Note that
 * metrics.multiple() returns 0 for a rugged trade; this is the one place the
 * displayed figure and the computed one deliberately differ.
 */
export function formatMultiple(value: number, rugged = false): string {
  if (rugged) return `${MINUS}1.00x`;
  return `${value >= 1 ? '+' : MINUS}${value.toFixed(2)}x`;
}

/** Compact: 14m · 2h 14m · 1d 4h */
export function formatDuration(minutes: number | null | undefined): string {
  if (minutes == null || !Number.isFinite(minutes) || minutes < 0) return '—';

  const total = Math.floor(minutes);
  if (total < 60) return `${total}m`;

  const hours = Math.floor(total / 60);
  const mins = total % 60;

  if (hours < 24) return `${hours}h ${String(mins).padStart(2, '0')}m`;

  const days = Math.floor(hours / 24);
  return `${days}d ${hours % 24}h`;
}

/** 45% — win rates and other rates. */
export function formatPercent(ratio: number | null | undefined): string {
  if (ratio == null || !Number.isFinite(ratio)) return '—';
  return `${Math.round(ratio * 100)}%`;
}

/** 03:02 — clock time in the trading timezone. */
export function formatClock(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone,
  }).format(new Date(iso));
}

/**
 * 2026-08-09 — a bare ISO date in the trading timezone, so trade_day
 * arithmetic (which rolls at 5am local) is legible without a clock.
 */
export function formatDate(iso: string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone,
  }).formatToParts(new Date(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/**
 * UTC+5:30 — the timezone's shortOffset, used everywhere a hand-typed or
 * displayed timestamp needs to say which zone it is in. Not a clock value;
 * only what the offset would be right now.
 */
export function tzOffset(timeZone: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      timeZoneName: 'shortOffset',
    }).formatToParts(new Date());
    return parts.find((p) => p.type === 'timeZoneName')?.value ?? '';
  } catch {
    return '';
  }
}
