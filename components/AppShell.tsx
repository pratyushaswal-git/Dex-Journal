import { BottomNav } from '@/components/BottomNav';
import { SideNav } from '@/components/SideNav';

/**
 * The chrome every screen sits in.
 *
 * Mobile keeps the 62px bottom bar; desktop swaps it for the 180px sidebar.
 * Only one is ever in the tree's flow, so the layout is a row on desktop and a
 * column on mobile without either screen knowing about the other.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-[100dvh] bg-page">
      <SideNav />
      <div className="flex min-h-[100dvh] min-w-0 flex-1 flex-col">
        {children}
        <BottomNav />
      </div>
    </div>
  );
}
