import clsx from 'clsx';
import { BottomNav } from '@/components/BottomNav';
import { SideNav } from '@/components/SideNav';

/**
 * The chrome every screen sits in.
 *
 * Mobile keeps the 62px bottom bar; desktop swaps it for the 180px sidebar.
 * Only one is ever in the tree's flow, so the layout is a row on desktop and a
 * column on mobile without either screen knowing about the other.
 */
export function AppShell({
  children,
  /**
   * Pin the shell to exactly one viewport and let the screen distribute that
   * height itself, instead of growing the document. Quick Log is the only
   * screen built this way: the form is anchored near the thumb and the open
   * positions take whatever is left, scrolling inside their own block. Every
   * other screen is a list that should scroll the page.
   */
  fill,
}: {
  children: React.ReactNode;
  fill?: boolean;
}) {
  return (
    <div className={clsx('flex bg-page', fill ? 'h-[100dvh]' : 'min-h-[100dvh]')}>
      <SideNav />
      <div
        className={clsx(
          'flex min-w-0 flex-1 flex-col',
          fill ? 'h-full min-h-0 overflow-hidden' : 'min-h-[100dvh]'
        )}
      >
        {children}
        <BottomNav />
      </div>
    </div>
  );
}
