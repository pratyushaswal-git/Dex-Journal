#!/usr/bin/env node
/**
 * Renders the app icons from the Brand file's mark.
 *
 *   npm run icons
 *
 * The mark is a multiple sign ruled off by a ledger line, on a 64 grid:
 * strokes 7 units, rule 4, cap radius half-stroke. Nothing rotates, nothing
 * gradients. Colours come from the tokens — never hard-code them elsewhere.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';

const OUT = resolve(process.cwd(), 'public');
mkdirSync(OUT, { recursive: true });

const TOKEN = {
  iconTile: '#0F1316', // --icon-tile
  bone: '#E6E2D8', // --cta-bg, dark
  ruleDark: '#5A636C', // --faint, dark
  ink: '#0B0D0F', // --cta-ink, dark
  ruleLight: '#8A949E', // --muted, dark
  mono: '#E8EBED', // --ink, dark
};

/** The standard mark: rounded tile, multiple, ledger rule beneath. */
const tile = ({ bg, stroke, rule }) => `
<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64" fill="none">
  <rect width="64" height="64" rx="15" fill="${bg}"/>
  <path d="M18 16 L46 40" stroke="${stroke}" stroke-width="7" stroke-linecap="round"/>
  <path d="M46 16 L18 40" stroke="${stroke}" stroke-width="7" stroke-linecap="round"/>
  <path d="M14 52 H50" stroke="${rule}" stroke-width="4" stroke-linecap="round"/>
</svg>`;

/**
 * Maskable: square bleed, mark pulled into the 80% safe zone so a circular
 * or squircle mask can't clip the strokes.
 */
const maskable = `
<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64" fill="none">
  <rect width="64" height="64" fill="${TOKEN.iconTile}"/>
  <path d="M21.5 21 L42.5 39" stroke="${TOKEN.bone}" stroke-width="5.3" stroke-linecap="round"/>
  <path d="M42.5 21 L21.5 39" stroke="${TOKEN.bone}" stroke-width="5.3" stroke-linecap="round"/>
  <path d="M18.5 48 H45.5" stroke="${TOKEN.ruleDark}" stroke-width="3" stroke-linecap="round"/>
</svg>`;

/** At 32px the rule drops — it would read as noise, and the strokes thicken. */
const favicon = `
<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64" fill="none">
  <rect width="64" height="64" rx="15" fill="${TOKEN.iconTile}"/>
  <path d="M17 17 L47 41" stroke="${TOKEN.bone}" stroke-width="8" stroke-linecap="round"/>
  <path d="M47 17 L17 41" stroke="${TOKEN.bone}" stroke-width="8" stroke-linecap="round"/>
</svg>`;

/** Monochrome: one colour on transparent, for OS tinting. */
const mono = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">
  <path d="M18 16 L46 40" stroke="${TOKEN.mono}" stroke-width="7" stroke-linecap="round"/>
  <path d="M46 16 L18 40" stroke="${TOKEN.mono}" stroke-width="7" stroke-linecap="round"/>
  <path d="M14 52 H50" stroke="${TOKEN.mono}" stroke-width="4" stroke-linecap="round"/>
</svg>`;

const dark = tile({ bg: TOKEN.iconTile, stroke: TOKEN.bone, rule: TOKEN.ruleDark });
const light = tile({ bg: TOKEN.bone, stroke: TOKEN.ink, rule: TOKEN.ruleLight });

const png = (svg, size, name) =>
  sharp(Buffer.from(svg)).resize(size, size).png({ compressionLevel: 9 }).toFile(resolve(OUT, name));

await Promise.all([
  png(dark, 192, 'icon-192.png'),
  png(dark, 512, 'icon-512.png'),
  // iOS ignores maskable and applies its own mask, so it gets the light tile
  // that reads on both home-screen backgrounds.
  png(light, 180, 'apple-touch-icon.png'),
  png(maskable, 512, 'icon-maskable-512.png'),
  png(favicon, 32, 'favicon-32.png'),
]);

writeFileSync(resolve(OUT, 'icon-mono.svg'), mono.trim());

console.log('Wrote icon-192, icon-512, apple-touch-icon, icon-maskable-512, favicon-32, icon-mono.svg');
