'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import clsx from 'clsx';
import { NAV_ITEMS, NavIcon } from '@/components/nav-items';

/**
 * Mobile navigation: a 62px bottom bar on --sunken, five equal columns.
 *
 * The active tab is a 2px --cta-bg top border with an --ink label — not blue.
 * Blue is focus rings only. Hidden on desktop, where SideNav takes over.
 */
export function BottomNav() {
  const pathname = usePathname();

  return (
    <>
      {/*
       * The bar is fixed, so a long screen (Settings) keeps it in thumb reach
       * instead of parking it at the end of the scroll. This spacer stays in
       * the flow at exactly the bar's height, so every screen's own layout
       * maths — the flex-1 columns on Quick Log, the scroll length of the
       * Journal — is unchanged and nothing hides behind the bar.
       */}
      <div
        aria-hidden
        className="min-h-[calc(62px_+_max(env(safe-area-inset-bottom),10px))] shrink-0 md:hidden"
      />
    {/*
     * The bar keeps the designed 62px of content. The pad below it is
     * max(safe-area, 10px) rather than the raw inset: Chrome on Android
     * reports an inset of 0 while still drawing its gesture bar right under
     * the labels, which left the row flush against it and awkward to hit.
     * In a standalone PWA the real inset is larger and wins.
     *
     * z-30 keeps it under the sheets and panels at z-50 — a close sheet must
     * cover the nav, not sit beside it.
     */}
    <nav className="fixed inset-x-0 bottom-0 z-30 grid min-h-[calc(62px_+_max(env(safe-area-inset-bottom),10px))] grid-cols-5 border-t border-hairline bg-sunken pb-[max(env(safe-area-inset-bottom),10px)] md:hidden">
      {NAV_ITEMS.map((item) => {
        const active = pathname === item.href;

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={clsx(
              'flex flex-col items-center justify-center gap-[5px] text-[10px] uppercase tracking-[0.06em]',
              // Pulled up 1px so the indicator sits on the bar's own hairline.
              active ? '-mt-px border-t-2 border-cta-bg font-semibold text-ink' : 'text-faint'
            )}
          >
            <NavIcon item={item} size={19} />
            <span>{item.short}</span>
          </Link>
        );
      })}
    </nav>
    </>
  );
}
