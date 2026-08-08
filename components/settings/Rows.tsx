'use client';

import clsx from 'clsx';

/** The shared furniture of the settings screen: hairline rows that scroll. */

export function Section({
  title,
  action,
  children,
  first = false,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  first?: boolean;
}) {
  return (
    <>
      <div
        className={clsx(
          'flex items-baseline justify-between px-gutter pb-2.5 font-mono text-[10px] uppercase tracking-[0.14em] text-faint md:px-0',
          first ? 'pt-[18px] md:pt-0' : 'pt-[22px] md:pt-6'
        )}
      >
        <span>{title}</span>
        {action}
      </div>
      {children}
    </>
  );
}

export function Row({
  label,
  children,
  tall = false,
  muted = false,
}: {
  label: React.ReactNode;
  children: React.ReactNode;
  tall?: boolean;
  muted?: boolean;
}) {
  return (
    <div
      className={clsx(
        'grid grid-cols-[1fr_auto] items-center gap-4 border-t border-rule px-gutter md:px-0',
        tall ? 'h-16' : 'h-row',
        muted && 'opacity-60'
      )}
    >
      <span className="text-[15px]">{label}</span>
      {children}
    </div>
  );
}

/** Caption under a row — 11px mono, never a full row of its own. */
export function Caption({ children }: { children: React.ReactNode }) {
  return (
    <p className="px-gutter pt-2.5 font-mono text-[11px] text-faint md:px-0">{children}</p>
  );
}

export function RowValue({ children }: { children: React.ReactNode }) {
  return <span className="font-mono text-[13px] text-muted">{children}</span>;
}
