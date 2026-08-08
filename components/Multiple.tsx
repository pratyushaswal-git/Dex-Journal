import clsx from 'clsx';

/**
 * The split multiple — the one thing this app is remembered by.
 *
 * Sign and whole number at display size, decimals at half size on the same
 * baseline, the sign occupying a fixed 0.62em column so a vertical list aligns
 * on the sign *and* again on the decimal point, the way a printed statement
 * does. Same anatomy at every step, so the eye learns one shape.
 *
 * Use this everywhere a multiple appears. Nothing else formats one.
 */

export type MultipleSize =
  | 'hero' // 56/28 · close sheet
  | 'detail' // 44/22 · trade detail
  | 'lead' // 28/15 · large inline
  | 'card' // 26/14 · journal card, mobile
  | 'compute' // 22/13 · backfill "computes to"
  | 'open' // 24/14 · open position row, desktop
  | 'row' // 20/12 · open position row, mobile
  | 'table' // 15/11 · journal table, desktop
  | 'chip'; // 11/9  · chip

/**
 * The decimal is NOT half the whole number below 26px — these are the values
 * from the component sheet, not a computed ratio. Do not derive them.
 */
const SCALE: Record<MultipleSize, { whole: number; decimal: number }> = {
  hero: { whole: 56, decimal: 28 },
  detail: { whole: 44, decimal: 22 },
  lead: { whole: 28, decimal: 15 },
  card: { whole: 26, decimal: 14 },
  compute: { whole: 22, decimal: 13 },
  open: { whole: 24, decimal: 14 },
  row: { whole: 20, decimal: 12 },
  table: { whole: 15, decimal: 11 },
  chip: { whole: 11, decimal: 9 },
};

/** Optical correction applied to the whole number at display sizes only. */
const TRACKED: ReadonlySet<MultipleSize> = new Set<MultipleSize>(['hero', 'detail']);

const MINUS = '−'; // true minus, never a hyphen
const SIGN_COLUMN = '0.62em';

type MultipleProps = {
  /**
   * The multiple itself — 2.29 renders +2.29x, 0.33 renders −0.33x. The sign
   * reports win or loss; the figure is the multiple, not the return.
   * Ignored when `rugged` is set.
   */
  value: number;
  size?: MultipleSize;
  /**
   * A rugged trade renders −1.00x in --faint, not in --loss: the loss is
   * already counted in the day's P&L and a red row would double-report it.
   */
  rugged?: boolean;
  className?: string;
};

export function Multiple({
  value,
  size = 'row',
  rugged = false,
  className,
}: MultipleProps) {
  const { whole: wholeSize, decimal: decimalSize } = SCALE[size];

  const isWin = !rugged && value >= 1;
  const fixed = (rugged ? 1 : value).toFixed(2);
  const [whole, decimals] = fixed.split('.');
  const sign = isWin ? '+' : MINUS;

  return (
    <span
      className={clsx(
        'inline-flex items-baseline font-mono tabular-nums',
        rugged ? 'text-faint' : isWin ? 'text-win' : 'text-loss',
        size === 'chip' &&
          'rounded-meta border border-hairline bg-input px-2 py-[5px]',
        className
      )}
      aria-label={`${sign}${fixed}x`}
    >
      <span
        aria-hidden
        style={{ width: SIGN_COLUMN, fontSize: wholeSize, lineHeight: 1 }}
      >
        {sign}
      </span>
      <span
        aria-hidden
        style={{
          fontSize: wholeSize,
          lineHeight: 1,
          letterSpacing: TRACKED.has(size) ? '-0.03em' : undefined,
        }}
      >
        {whole}
      </span>
      <span aria-hidden style={{ fontSize: decimalSize, lineHeight: 1 }}>
        .{decimals}x
      </span>
    </span>
  );
}
