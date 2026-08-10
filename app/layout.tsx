import type { Metadata, Viewport } from 'next';
import { Archivo, IBM_Plex_Mono } from 'next/font/google';
import { ThemeProvider } from '@/components/ThemeProvider';
import { SyncProvider } from '@/components/SyncProvider';
import { THEME_BOOT_SCRIPT, THEME_COLOR } from '@/lib/theme';
import './globals.css';

// Self-hosted at build time by next/font — no request to Google at runtime.
// Subset to Latin; a font swap on a screen made almost entirely of numbers is
// very visible, so both faces block rather than swap.
const archivo = Archivo({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-archivo',
  display: 'block',
});

const plexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-plex-mono',
  display: 'block',
});

export const metadata: Metadata = {
  title: 'DEX Journal',
  description: 'Every trade, ruled.',
  applicationName: 'DEX Journal',
  manifest: '/manifest.json',
  appleWebApp: { capable: true, title: 'Journal', statusBarStyle: 'black-translucent' },
  icons: {
    icon: [
      { url: '/favicon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: '/apple-touch-icon.png',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // The app is full-bleed on a phone; the safe-area insets are handled in CSS.
  viewportFit: 'cover',
  // Stops the double-tap zoom that a fast tapping rhythm otherwise triggers.
  maximumScale: 1,
  userScalable: false,
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: THEME_COLOR.dark },
    { media: '(prefers-color-scheme: light)', color: THEME_COLOR.light },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Must be inline, synchronous, and first. A React effect is too late:
            without this every launch flashes the wrong theme. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body className={`${archivo.variable} ${plexMono.variable}`}>
        <ThemeProvider>
          <SyncProvider>{children}</SyncProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
