#!/usr/bin/env node
/**
 * Seeds plausible fake trades so Journal and Insights can be built and
 * verified before enough real history exists.
 *
 *   npm run seed          # 60 trades over the last 30 days
 *   npm run seed 120      # 120 trades
 *   npm run seed -- --clear
 *
 * Writes straight to Supabase with the service role key; the app pulls them
 * down on its next sync. Never run this against data you care about — --clear
 * deletes every trade in the table.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

function loadEnv() {
  const text = readFileSync(resolve(process.cwd(), '.env.local'), 'utf8');
  const env = {};
  for (const line of text.split('\n')) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    // Values are stored with $ backslash-escaped for dotenv; undo that here.
    if (match) env[match[1]] = match[2].trim().replace(/\\\$/g, '$');
  }
  return env;
}

const env = loadEnv();
const URL_BASE = `${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1`;
const KEY = env.SUPABASE_SERVICE_ROLE_KEY;

if (!URL_BASE || !KEY) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local');
  process.exit(1);
}

const headers = {
  apikey: KEY,
  Authorization: `Bearer ${KEY}`,
  'content-type': 'application/json',
};

const args = process.argv.slice(2);
const clearOnly = args.includes('--clear');
const count = Number(args.find((a) => /^\d+$/.test(a))) || 60;

if (clearOnly) {
  const response = await fetch(`${URL_BASE}/trades?id=not.is.null`, {
    method: 'DELETE',
    headers,
  });
  console.log(response.ok ? 'All trades deleted.' : `Failed: ${response.status}`);
  process.exit(response.ok ? 0 : 1);
}

const sourcesResponse = await fetch(`${URL_BASE}/sources?select=id,name`, { headers });
const sources = await sourcesResponse.json();

if (!Array.isArray(sources) || !sources.length) {
  console.error('No sources found — apply migration 0001 first.');
  process.exit(1);
}

const TOKENS = [
  ['WIF', 'dogwifhat', 'solana', 'raydium'],
  ['POPCAT', 'Popcat', 'solana', 'raydium'],
  ['MOODENG', 'Moo Deng', 'solana', 'orca'],
  ['GIGA', 'Gigachad', 'solana', 'raydium'],
  ['BRETT', 'Brett', 'base', 'uniswap'],
  ['BANANA', 'Banana Gun', 'bsc', 'pancakeswap'],
  ['MICHI', 'michi', 'solana', 'meteora'],
  ['PNUT', 'Peanut', 'solana', 'raydium'],
];

const random = (min, max) => min + Math.random() * (max - min);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

const rows = [];

for (let i = 0; i < count; i++) {
  const [symbol, name, chain, dex] = pick(TOKENS);

  // Spread entries across the last 30 days, weighted toward evening hours
  // the way real memecoin trading is.
  const daysAgo = Math.floor(random(0, 30));
  const hour = Math.floor(random(0, 24));
  const entry = new Date();
  entry.setDate(entry.getDate() - daysAgo);
  entry.setHours(hour, Math.floor(random(0, 60)), 0, 0);

  const entryMcap = Math.round(random(40_000, 8_000_000));
  const entryPrice = entryMcap / 1_000_000_000;
  const size = pick([10, 20, 30, 50]);

  // Roughly a third rug or bleed out, which is what makes the win rate
  // interesting rather than uniformly rosy.
  const roll = Math.random();
  let status = 'open';
  let exitMcap = null;
  let exitPrice = null;
  let exitAt = null;

  if (roll < 0.08) {
    status = 'open';
  } else if (roll < 0.2) {
    status = 'rugged';
    exitMcap = 0;
    exitPrice = 0;
    exitAt = new Date(entry.getTime() + random(5, 180) * 60_000).toISOString();
  } else {
    status = 'closed';
    const ratio = Math.random() < 0.45 ? random(1.05, 4.2) : random(0.15, 0.98);
    exitMcap = Math.round(entryMcap * ratio);
    exitPrice = entryPrice * ratio;
    exitAt = new Date(entry.getTime() + random(4, 400) * 60_000).toISOString();
  }

  rows.push({
    contract_address: `seed${symbol}${i}`,
    chain,
    dex,
    symbol,
    token_name: name,
    entry_at: entry.toISOString(),
    entry_mcap: entryMcap,
    entry_price: entryPrice,
    entry_liquidity: Math.round(random(20_000, 900_000)),
    size_usd: size,
    exit_at: exitAt,
    exit_mcap: exitMcap,
    exit_price: exitPrice,
    status,
    entry_method: Math.random() < 0.15 ? 'manual' : 'live',
    source_id: pick(sources).id,
    note: null,
  });
}

const response = await fetch(`${URL_BASE}/trades`, {
  method: 'POST',
  headers: { ...headers, Prefer: 'return=minimal' },
  body: JSON.stringify(rows),
});

if (!response.ok) {
  console.error(`Insert failed: ${response.status} ${await response.text()}`);
  process.exit(1);
}

console.log(`Seeded ${count} trades. They arrive in the app on its next sync.`);
console.log('Remove them with: npm run seed -- --clear');
