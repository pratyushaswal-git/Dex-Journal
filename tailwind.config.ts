import type { Config } from 'tailwindcss';

/**
 * Every value here maps to a CSS custom property defined once in
 * app/globals.css. Nothing in this file is a literal colour — that is what
 * makes `bg-surface` mean the right thing in both themes without a single
 * component reading the theme in JavaScript.
 */
const config: Config = {
  darkMode: ['selector', '[data-theme="dark"]'],
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './lib/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        // tier 1
        page: 'var(--page)',
        deep: 'var(--deep)',
        surface: 'var(--surface)',
        input: 'var(--input)',
        hairline: 'var(--hairline)',
        ink: 'var(--ink)',
        muted: 'var(--muted)',
        faint: 'var(--faint)',
        'cta-bg': 'var(--cta-bg)',
        'cta-ink': 'var(--cta-ink)',
        win: 'var(--win)',
        loss: 'var(--loss)',
        warn: 'var(--warn)',
        focus: 'var(--focus)',

        // tier 2
        sunken: 'var(--sunken)',
        rule: 'var(--rule)',
        edge: 'var(--edge)',
        'edge-strong': 'var(--edge-strong)',
        'skeleton-dim': 'var(--skeleton-dim)',
        'cta-press': 'var(--cta-press)',
        'win-edge': 'var(--win-edge)',
        'loss-edge': 'var(--loss-edge)',
        'warn-edge': 'var(--warn-edge)',
        'win-wash': 'var(--win-wash)',
        'loss-wash': 'var(--loss-wash)',
        'icon-tile': 'var(--icon-tile)',
        'bar-win': 'var(--bar-win)',
        'bar-loss': 'var(--bar-loss)',
        'strip-active': 'var(--strip-active)',
      },
      borderRadius: {
        meta: '3px', // metadata chips
        control: '5px', // buttons, chips
        field: '6px', // inputs, paste target, backfill group
        card: '8px', // cards
        sheet: '14px', // close sheet top corners
      },
      spacing: {
        gutter: '22px', // screen gutter, mobile
        chip: '44px',
        btn: '46px',
        'btn-sheet': '48px',
        'row-backfill': '50px',
        row: '52px', // open position row, input, paste target
        nav: '62px',
      },
      minHeight: {
        nav: '62px',
      },
      fontFamily: {
        sans: ['var(--font-archivo)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-plex-mono)', 'ui-monospace', 'monospace'],
      },
      transitionDuration: {
        DEFAULT: '120ms',
      },
      boxShadow: {
        focus: '0 0 0 3px var(--focus-ring)',
      },
    },
  },
  plugins: [],
};

export default config;
