'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  applyTheme,
  readStoredTheme,
  resolveTheme,
  storeTheme,
  subscribeToSystemTheme,
  type ResolvedTheme,
  type ThemeChoice,
} from '@/lib/theme';

type ThemeContextValue = {
  /** What the user picked. `system` until they pin one. */
  choice: ThemeChoice;
  /** What that resolves to right now. */
  resolved: ResolvedTheme;
  setChoice: (next: ThemeChoice) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  // The boot script in <head> has already set data-theme correctly. These
  // start at the SSR-safe default and are corrected on mount, before which
  // nothing here renders anything theme-dependent.
  const [choice, setChoiceState] = useState<ThemeChoice>('system');
  const [resolved, setResolved] = useState<ResolvedTheme>('dark');

  useEffect(() => {
    const stored = readStoredTheme();
    setChoiceState(stored);
    setResolved(resolveTheme(stored));
  }, []);

  // Keep <html data-theme> and the status bar in step with the resolved value.
  useEffect(() => {
    applyTheme(resolved);
  }, [resolved]);

  // On System, follow the OS live — the user shouldn't have to relaunch the
  // PWA when their phone flips at sunset.
  useEffect(() => {
    if (choice !== 'system') return;
    return subscribeToSystemTheme(setResolved);
  }, [choice]);

  const setChoice = useCallback((next: ThemeChoice) => {
    setChoiceState(next);
    storeTheme(next);
    setResolved(resolveTheme(next));
  }, []);

  const value = useMemo(
    () => ({ choice, resolved, setChoice }),
    [choice, resolved, setChoice]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used inside <ThemeProvider>');
  }
  return context;
}
