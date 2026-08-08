export type ThemeChoice = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'dex-journal-theme';

/** --deep, per theme. Drives <meta name="theme-color"> and manifest. */
export const THEME_COLOR: Record<ResolvedTheme, string> = {
  dark: '#07090A',
  light: '#F4F1E9',
};

const DARK_QUERY = '(prefers-color-scheme: dark)';

export function prefersDark(): boolean {
  return typeof window !== 'undefined' && window.matchMedia(DARK_QUERY).matches;
}

export function resolveTheme(choice: ThemeChoice): ResolvedTheme {
  if (choice === 'system') return prefersDark() ? 'dark' : 'light';
  return choice;
}

export function readStoredTheme(): ThemeChoice {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'light' || stored === 'dark' || stored === 'system') {
      return stored;
    }
  } catch {
    // private mode, storage disabled — fall through
  }
  return 'system';
}

export function storeTheme(choice: ThemeChoice): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, choice);
  } catch {
    // nothing to do; the in-memory choice still applies for this session
  }
}

/**
 * Writes the resolved theme to <html> and syncs the status-bar colour.
 * This is the only place in the app that touches the theme imperatively —
 * no component reads the theme in JavaScript.
 */
export function applyTheme(resolved: ResolvedTheme): void {
  document.documentElement.dataset.theme = resolved;

  // The document ships two media-scoped theme-color metas so the status bar is
  // right before any JavaScript runs. Those follow the *system*, so a pinned
  // theme needs an override — an unscoped meta, appended last, which is the
  // one the browser then uses.
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"][data-pinned]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    meta.dataset.pinned = '';
    document.head.appendChild(meta);
  }
  meta.content = THEME_COLOR[resolved];
}

export function subscribeToSystemTheme(
  onChange: (resolved: ResolvedTheme) => void
): () => void {
  const query = window.matchMedia(DARK_QUERY);
  const handler = (event: MediaQueryListEvent) =>
    onChange(event.matches ? 'dark' : 'light');

  query.addEventListener('change', handler);
  return () => query.removeEventListener('change', handler);
}

/**
 * Runs inline and synchronously in <head>, before first paint. A React effect
 * is too late — without this, every launch flashes the wrong theme.
 * Kept as a string so it can be inlined verbatim; it must not reference
 * anything outside itself.
 */
export const THEME_BOOT_SCRIPT = `(function(){try{var t=localStorage.getItem('${THEME_STORAGE_KEY}')||'system';var d=t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':'light'}catch(e){document.documentElement.dataset.theme='dark'}})()`;
