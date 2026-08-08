import type { ReactNode } from 'react';

/**
 * The five destinations, shared by the mobile bottom bar and the desktop
 * sidebar. Mobile abbreviates two of them to fit five columns; desktop has the
 * room to spell them out, and the designs do.
 */
export type NavItem = {
  href: string;
  short: string;
  long: string;
  icon: ReactNode;
};

export const NAV_ITEMS: NavItem[] = [
  {
    href: '/',
    short: 'Log',
    long: 'Log',
    icon: <path d="M10 4.5v11M4.5 10h11" />,
  },
  {
    href: '/journal',
    short: 'Journal',
    long: 'Journal',
    icon: <path d="M3.5 6h13M3.5 10h13M3.5 14h8" />,
  },
  {
    href: '/watchlist',
    short: 'Watch',
    long: 'Watchlist',
    icon: (
      <>
        <circle cx="10" cy="10" r="6" />
        <circle cx="10" cy="10" r="1.3" fill="currentColor" stroke="none" />
      </>
    ),
  },
  {
    href: '/insights',
    short: 'Insights',
    long: 'Insights',
    icon: <path d="M5 15.5V9.5M10 15.5V4.5M15 15.5v-4" />,
  },
  {
    href: '/settings',
    short: 'Set',
    long: 'Settings',
    icon: (
      <>
        <path d="M3.5 7.5h13M3.5 13h13" />
        <circle cx="8" cy="7.5" r="1.9" />
        <circle cx="13" cy="13" r="1.9" />
      </>
    ),
  },
];

export function NavIcon({ item, size }: { item: NavItem; size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      aria-hidden
    >
      {item.icon}
    </svg>
  );
}
