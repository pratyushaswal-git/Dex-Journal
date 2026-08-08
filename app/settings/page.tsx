import { AppShell } from '@/components/AppShell';

/** Placeholder — Settings arrives at Build Order step 14. */
export default function SettingsPage() {
  return (
    <AppShell>
      <header className="px-gutter pt-6 md:px-7">
        <h1 className="text-[22px] font-semibold tracking-[-0.015em]">Settings</h1>
      </header>
      <div className="flex flex-1 items-center justify-center px-gutter">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-faint">
          build order step 14
        </p>
      </div>
    </AppShell>
  );
}
