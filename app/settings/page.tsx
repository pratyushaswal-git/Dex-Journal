import { BottomNav } from '@/components/BottomNav';

/** Placeholder — Settings arrives at Build Order step 14. */
export default function SettingsPage() {
  return (
    <div className="flex min-h-[100dvh] flex-col bg-page">
      <header className="px-gutter pt-6">
        <h1 className="text-[22px] font-semibold tracking-[-0.015em]">Settings</h1>
      </header>
      <div className="flex flex-1 items-center justify-center px-gutter">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-faint">
          build order step 14
        </p>
      </div>
      <BottomNav />
    </div>
  );
}
