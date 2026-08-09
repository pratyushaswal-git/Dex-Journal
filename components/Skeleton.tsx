/**
 * Loading skeletons.
 *
 * Every one of these is drawn in the shape of the row it stands in for, so the
 * real content lands without shifting a pixel. They are deliberately static —
 * the token card skeleton has always been, the design animates nothing, and a
 * local read resolves in well under the time a pulse would take to be read as
 * anything but noise.
 *
 * Primary bars use --input, secondary --skeleton-dim, exactly as the token card
 * does. No component here hard-codes a colour.
 */

import clsx from 'clsx';

/** One block. Width is a percentage so a row scales with its column. */
export function Bar({
  w,
  h = 12,
  dim,
  className,
}: {
  w: string;
  h?: number;
  dim?: boolean;
  className?: string;
}) {
  return (
    <div
      style={{ width: w, height: h }}
      className={clsx('rounded-meta', dim ? 'bg-skeleton-dim' : 'bg-input', className)}
    />
  );
}

/* ------------------------------ journal ------------------------------ */

/** Mobile journal card: ticker + chain chip, two figure lines, multiple + P&L. */
export function TradeCardSkeleton() {
  return (
    <div className="flex w-full items-start justify-between border-t border-rule px-gutter py-3.5">
      <div className="flex flex-col gap-[9px]">
        <div className="flex items-center gap-[9px]">
          <Bar w="64px" h={14} />
          <Bar w="30px" h={12} dim />
        </div>
        <Bar w="132px" h={10} dim />
        <Bar w="108px" h={10} dim />
      </div>

      <div className="flex flex-col items-end gap-[7px]">
        <Bar w="76px" h={18} />
        <Bar w="48px" h={12} dim />
      </div>
    </div>
  );
}

/**
 * Desktop journal table. Headers are real — they are not data and there is no
 * reason to withhold them — so only the rows stand in.
 */
export function TradeRowsSkeleton({
  columns,
  rows = 6,
}: {
  columns: string;
  rows?: number;
}) {
  return (
    <>
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          style={{ gridTemplateColumns: columns }}
          className="grid h-row w-full items-center border-b border-rule"
        >
          <Bar w="86px" h={11} dim />
          <Bar w="58px" h={13} />
          <Bar w="34px" h={10} dim />
          <Bar w="62px" h={11} dim />
          <Bar w="44px" h={11} className="justify-self-end" />
          <Bar w="56px" h={11} className="justify-self-end" />
          <Bar w="56px" h={11} className="justify-self-end" dim />
          <Bar w="64px" h={14} className="justify-self-end" />
          <Bar w="58px" h={11} className="justify-self-end" />
          <Bar w="42px" h={11} className="justify-self-end" dim />
        </div>
      ))}
    </>
  );
}

/** A day heading plus its cards — what the mobile journal actually looks like. */
export function JournalSkeleton({ groups = 2, perGroup = 3 }: { groups?: number; perGroup?: number }) {
  return (
    <div aria-hidden>
      {Array.from({ length: groups }, (_, group) => (
        <section key={group}>
          <div className="px-gutter pb-1.5 pt-3">
            <Bar w="96px" h={10} dim />
          </div>
          {Array.from({ length: perGroup }, (_, row) => (
            <TradeCardSkeleton key={row} />
          ))}
        </section>
      ))}
    </div>
  );
}

/* ----------------------------- watchlist ----------------------------- */

/**
 * Mobile watchlist row: ticker + chain, added line, age; right stack has the
 * big delta, the live mcap and the live price. Matches the real row's
 * three-line-on-both-sides silhouette so nothing shifts when data lands
 * (before this: 61px vs 104px, a ~130px jump for three rows).
 */
export function WatchlistRowSkeleton() {
  return (
    <div className="flex w-full items-start justify-between border-b border-rule px-gutter py-4">
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-[9px]">
          <Bar w="58px" h={14} />
          <Bar w="30px" h={12} dim />
        </div>
        <Bar w="146px" h={10} dim />
        <Bar w="60px" h={10} dim />
      </div>
      <div className="flex flex-col items-end gap-1">
        <Bar w="80px" h={24} />
        <Bar w="72px" h={12} dim />
        <Bar w="88px" h={12} dim />
      </div>
    </div>
  );
}

/** Desktop watchlist table rows — eight columns on 60px rows. */
export function WatchlistRowsSkeleton({
  columns,
  rows = 5,
}: {
  columns: string;
  rows?: number;
}) {
  return (
    <>
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          style={{ gridTemplateColumns: columns }}
          className="grid h-[60px] w-full items-center border-b border-rule px-7"
        >
          <Bar w="58px" h={13} />
          <Bar w="34px" h={10} dim />
          <Bar w="52px" h={11} className="justify-self-end" dim />
          <Bar w="62px" h={11} className="justify-self-end" dim />
          <Bar w="52px" h={11} className="justify-self-end" />
          <Bar w="62px" h={11} className="justify-self-end" />
          <Bar w="66px" h={18} className="justify-self-end" />
          <Bar w="40px" h={11} className="justify-self-end" dim />
        </div>
      ))}
    </>
  );
}

/* ---------------------------- open positions ---------------------------- */

/** 64px desktop open-position row: four columns, same grid as the real one. */
export function DesktopPositionRowSkeleton({ columns }: { columns: string }) {
  return (
    <div
      style={{ gridTemplateColumns: columns }}
      className="grid h-16 w-full items-center border-b border-rule px-7"
    >
      <div className="flex flex-col gap-1.5">
        <Bar w="64px" h={15} />
        <Bar w="96px" h={10} dim />
      </div>
      <Bar w="72px" h={12} className="justify-self-end" dim />
      <Bar w="80px" h={14} className="justify-self-end" />
      <Bar w="70px" h={22} className="justify-self-end" />
    </div>
  );
}

/* ------------------------------ settings ------------------------------ */

/** Source rows in Settings — a name and its trade count. */
export function SourceRowsSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div aria-hidden>
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          className="flex h-row-backfill items-center justify-between border-t border-rule px-gutter md:px-0"
        >
          <Bar w="88px" h={13} />
          <Bar w="52px" h={11} dim />
        </div>
      ))}
    </div>
  );
}
