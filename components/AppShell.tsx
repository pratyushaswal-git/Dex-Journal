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
  /**
   * Suppress the mobile bottom nav for a mode screen. Backfill is the case:
   * with the nav present, the Log tab reads active and tapping it silently
   * discards what the user was typing. Desktop is unaffected — BottomNav is
   * `md:hidden` anyway, and SideNav is not gated by this.
   *
   * Both the fixed bar and its in-flow spacer must go together; leaving the
   * spacer produces a 72px hole.
   */
  hideNav,
}: {
  children: React.ReactNode;
  fill?: boolean;
  hideNav?: boolean;
}) {
  return (
    <div className={clsx('flex bg-page', fill ? 'h-[100dvh]' : 'min-h-[100dvh]')}>
      <SideNav />
      {/*
       * pt on the inner column, not the outer row: the outer row also holds
       * SideNav, and padding there would put a strip of --page above the
       * --sunken sidebar. env() is 0 where there is no inset, so no md:
       * override is needed. When `fill` is set the padding still comes out of
       * a fixed 100dvh — the min-h-[24px] flex-1 spacer on Quick Log absorbs
       * it.
       */}
      <div
        className={clsx(
          'flex min-w-0 flex-1 flex-col pt-[var(--safe-top)]',
          fill ? 'h-full min-h-0 overflow-hidden' : 'min-h-[100dvh]'
        )}
      >
        {children}
        {!hideNav && <BottomNav />}
      </div>
    </div>
  );
}
