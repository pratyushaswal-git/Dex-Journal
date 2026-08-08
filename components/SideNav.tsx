'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import clsx from 'clsx';
import { NAV_ITEMS, NavIcon } from '@/components/nav-items';

/**
 * Desktop navigation: a 180px sidebar on --sunken.
 *
 * The active item is a 2px --cta-bg left border on --surface — the same
 * "loudest neutral" the mobile bar uses on its top edge, never blue. The
 * keyboard shortcuts show only on the log screen, because that is the only
 * screen they act on.
 */
export function SideNav() {
  const pathname = usePathname();

  return (
    <nav className="hidden w-[180px] shrink-0 flex-col gap-0.5 border-r border-hairline bg-sunken py-6 md:flex">
      <div className="px-[22px] pb-[22px] font-mono text-[11px] uppercase tracking-[0.12em] text-faint">
        DEX Journal
      </div>

      {NAV_ITEMS.map((item) => {
        const active = pathname === item.href;

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={clsx(
              'flex h-10 items-center gap-2.5 text-sm',
              active
                // 20px of padding rather than 22px, so the 2px border sits in
                // the gutter instead of shifting the label.
                ? 'border-l-2 border-cta-bg bg-surface pl-5 pr-[22px] font-semibold text-ink'
                : 'px-[22px] text-muted hover:text-ink'
            )}
          >
            <NavIcon item={item} size={17} />
            {item.long}
          </Link>
        );
      })}

      {pathname === '/' && (
        <div className="mt-auto px-[22px] font-mono text-[10px] leading-[1.7] text-faint">
          ⌘V paste
          <br />
          ⌘K sources
          <br />
          ⌘⏎ log entry
        </div>
      )}
    </nav>
  );
}
