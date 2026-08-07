import Link from 'next/link';

/**
 * Placeholder. Quick Log lands here at Build Order step 7 — until then this
 * route exists only so the shell builds and routes.
 */
export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-page px-gutter">
      <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-faint">
        DEX Journal
      </span>
      <Link
        href="/kitchen-sink"
        className="font-mono text-[13px] text-muted underline underline-offset-4"
      >
        kitchen sink
      </Link>
    </main>
  );
}
