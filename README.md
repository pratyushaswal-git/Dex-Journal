# DEX Journal

A trading journal for on-chain (DEX) token trades, built to log a trade from a phone in under ten
seconds. Paste a token address and the app looks up the live price, market cap and liquidity, so the
only thing left to type is the size. Close the position later and it records the exit the same way.
Every trade lands in a journal with day-by-day P&L, win rate and average multiple.

It is a single-user app I built for my own trading, so the live deployment is locked behind a PIN and
there is no public demo. The interesting parts are in the code, described below.

---

## Features

- **Quick Log (`/`):** paste a Solana or EVM address, or a DexScreener link. The token card resolves while
  you are still choosing a size, using preset size chips so the keyboard rarely opens. Today's P&L, win
  rate and open exposure sit at the top; everything you tap sits in the lower two-thirds of the screen.
- **Open positions:** live market cap and the multiple since entry, refreshed every 30 seconds. Close a
  position with an optional note, or mark it **Rugged** (a total loss, recorded without a price fetch
  because a drained pool returns meaningless numbers).
- **Manual mode:** backfill past trades by hand. They are flagged so typed-in timestamps can be kept out of
  time-of-day analysis.
- **Journal:** a P&L strip for the week, then every trade as a card on phones and a full table on desktop.
  Filters (date, chain, source, status, win or loss) run in memory and live in the URL. Rows edit inline.
- **Watchlist:** tokens you passed on, grouped into named lists, showing what they would have returned
  since you added them.
- **Settings:** trading-day timezone and rollover hour, size presets, sources (with merge, so two spellings
  of the same caller don't split their stats), theme and PIN.
- **Installable PWA** (Serwist) with dark and light themes.

## Engineering notes

- **A 4-digit PIN that can't be brute-forced.** A 4-digit PIN is 10,000 guesses, so the lockout is the whole
  of the security. It is kept in the database (`auth_attempts`), not in memory (serverless cold starts would
  reset it) and not in a cookie (the attacker controls that). After five failures the wait doubles from
  30 seconds up to 15 minutes. The PIN is a bcrypt hash at cost 12, verified on the Node runtime; the Edge
  middleware only checks the signed session cookie. Changing the PIN needs a session and the current PIN,
  and goes through the same lockout, so a stolen session can't be used to guess it.
- **The deepest pool is the real price.** DexScreener returns every trading pair for a token (wrapped SOL
  has about 30). The client picks the pair with the most USD liquidity rather than the first one, and flags
  liquidity too thin to trade at. DexScreener allows browser requests, so prices are fetched straight from
  the client, saving a server round trip. Open positions and the watchlist share one batched 30-second poll.
- **Rolling back a design that didn't hold up.** The first version was local-first: IndexedDB (Dexie) was the
  read path, and an outbox synced writes to Supabase in the background. In production the sync lost rows,
  and each fix opened another edge case. I replaced it with an online-only design: SWR reads from
  `/api/*`, writes are optimistic and reconciled with the server's answer, and a failed save rolls back
  with a visible error. It gave up offline logging for data that can't silently disappear.
- **Database access only through the server.** Row level security is on with no policies, so the public
  Supabase key can read nothing; the API routes use a server-only client. Seven SQL migrations in
  `supabase/migrations/`.
- **No chart library.** Charts are hand-written SVG to keep the bundle small on a phone.
- **Insights are deliberately not built yet.** Win rate by entry hour or by source means nothing over a
  handful of trades, so the screen shows how many trades are needed before the panels unlock.

## Tech stack

| | |
|---|---|
| Framework | Next.js 14 (App Router), React 18, TypeScript |
| Data | Supabase Postgres behind Next.js API routes, SWR on the client |
| Auth | Single PIN, bcrypt, signed httpOnly cookie, durable lockout |
| Market data | DexScreener public API |
| Styling | Tailwind CSS with design tokens as CSS custom properties |
| PWA | Serwist |
| Hosting | Vercel and Supabase, both in Mumbai |

## Run it locally

You need Node 20+ and a Supabase project.

```bash
npm install
cp .env.example .env.local   # Supabase URL, service-role key and a session secret
npm run set-pin              # asks for a PIN with echo off and writes APP_PIN_HASH
npm run dev                  # http://localhost:3000
```

Apply the migrations in `supabase/migrations/` in order (SQL editor or `supabase db push`).
`npm run seed` adds sample trades.

## Project layout

```
app/
├── page.tsx              # Quick Log and open positions
├── journal/, watchlist/, insights/, settings/, login/
└── api/                  # session, pin, trades, sources, watchlist, watchlist-lists
lib/
├── auth.ts               # PIN verification and lockout (Node runtime)
├── dexscreener.ts        # pair selection and address parsing
├── usePrices.ts          # the single batched price poll
├── metrics.ts            # P&L, win rate and multiples
└── resources.ts          # SWR hooks with optimistic writes
middleware.ts             # protects every page except /login
supabase/migrations/      # schema, RLS, auth_attempts
```

## Author

Built by [Pratyush](https://pratyushbuilds.com/engineering), a software engineer in Hyderabad, India.

## License

© Pratyush. The source is public to read and learn from. It is not licensed for reuse or
redistribution.
