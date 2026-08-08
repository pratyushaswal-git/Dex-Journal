'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import clsx from 'clsx';

/**
 * 62px bottom bar on --sunken, five equal columns.
 *
 * The active tab is a 2px --cta-bg top border with an --ink label — not blue.
 * Blue is focus rings only.
 */

const TABS = [
  {
    href: '/',
    label: 'Log',
    icon: <path d="M10 4.5v11M4.5 10h11" />,
  },
  {
    href: '/journal',
    label: 'Journal',
    icon: <path d="M3.5 6h13M3.5 10h13M3.5 14h8" />,
  },
  {
    href: '/watchlist',
    label: 'Watch',
    icon: (
      <>
        <circle cx="10" cy="10" r="6" />
        <circle cx="10" cy="10" r="1.3" fill="currentColor" stroke="none" />
      </>
    ),
  },
  {
    href: '/insights',
    label: 'Insights',
    icon: <path d="M5 15.5V9.5M10 15.5V4.5M15 15.5v-4" />,
  },
  {
    href: '/settings',
    label: 'Set',
    icon: (
      <>
        <path d="M3.5 7.5h13M3.5 13h13" />
        <circle cx="8" cy="7.5" r="1.9" />
        <circle cx="13" cy="13" r="1.9" />
      </>
    ),
  },
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    // The bar stays 62px of content; the safe-area pad sits below it, keeping
    // the labels clear of the iOS home indicator that viewportFit:cover would
    // otherwise let them slide under.
    <nav className="grid min-h-nav shrink-0 grid-cols-5 border-t border-hairline bg-sunken pb-[env(safe-area-inset-bottom)]">
      {TABS.map((tab) => {
        const active = pathname === tab.href;

        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? 'page' : undefined}
            className={clsx(
              'flex flex-col items-center justify-center gap-[5px] text-[10px] uppercase tracking-[0.06em]',
              // Pulled up 1px so the indicator sits on the bar's own hairline.
              active ? '-mt-px border-t-2 border-cta-bg font-semibold text-ink' : 'text-faint'
            )}
          >
            <svg
              width="19"
              height="19"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              aria-hidden
            >
              {tab.icon}
            </svg>
            <span>{tab.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
