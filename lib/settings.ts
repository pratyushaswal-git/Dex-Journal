'use client';

import { useEffect, useState } from 'react';

/**
 * User settings — timezone, rollover hour, size presets.
 *
 * These are single-device UI preferences, so they live in localStorage rather
 * than the server. Theme is already stored the same way. Setting one is
 * synchronous and takes effect on the next render; no network anywhere.
 */

export type Settings = {
  timezone: string;
  /** The trading day rolls here, so a 1:30am close belongs to the day before. */
  rolloverHour: number;
  sizePresets: number[];
};

export const DEFAULT_SETTINGS: Settings = {
  timezone: 'Asia/Kolkata',
  rolloverHour: 5,
  sizePresets: [10, 20, 30, 50],
};

const STORAGE_KEY = 'dex-journal-settings';

/**
 * Broadcast to every hook instance so a change in one tab or one component
 * reaches the rest without a reload. `storage` events fire for other tabs
 * only, hence the custom event for same-tab notifications.
 */
const SETTINGS_EVENT = 'dex-journal-settings-changed';

function readStored(): Partial<Settings> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<Settings>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function resolveSettings(): Settings {
  return { ...DEFAULT_SETTINGS, ...readStored() };
}

export function useSettings(): Settings {
  // Start from the defaults on the server; the mount effect swaps in the
  // stored values without a hydration mismatch, because the defaults are
  // stable across renders on both sides.
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);

  useEffect(() => {
    setSettings(resolveSettings());
    const onChange = () => setSettings(resolveSettings());
    window.addEventListener(SETTINGS_EVENT, onChange);
    window.addEventListener('storage', onChange);
    return () => {
      window.removeEventListener(SETTINGS_EVENT, onChange);
      window.removeEventListener('storage', onChange);
    };
  }, []);

  return settings;
}

export function saveSettings(patch: Partial<Settings>): void {
  if (typeof window === 'undefined') return;
  const next = { ...resolveSettings(), ...patch };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage full or blocked (private mode); the change is lost and the
    // caller sees nothing update, which is the honest outcome.
    return;
  }
  window.dispatchEvent(new Event(SETTINGS_EVENT));
}
