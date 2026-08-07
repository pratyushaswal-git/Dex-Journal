import { BottomNav } from '@/components/BottomNav';

/** Placeholder — Journal arrives at Build Order step 11. */
export default function JournalPage() {
  return (
    <div className="flex min-h-[100dvh] flex-col bg-page">
      <header className="px-gutter pt-6">
        <h1 className="text-[22px] font-semibold tracking-[-0.015em]">Journal</h1>
      </header>
      <div className="flex flex-1 items-center justify-center px-gutter">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-faint">
          build order step 11
        </p>
      </div>
      <BottomNav />
    </div>
  );
}
