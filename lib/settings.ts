import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';

/**
 * User settings, mirrored in the Dexie `meta` store. The Settings screen
 * (Build Order step 14) edits these; until then the defaults apply.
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

export const META_SETTINGS = 'settings';

export function useSettings(): Settings {
  const stored = useLiveQuery(() => db.meta.get(META_SETTINGS), [], undefined);
  return { ...DEFAULT_SETTINGS, ...((stored?.value as Partial<Settings>) ?? {}) };
}

export async function saveSettings(patch: Partial<Settings>): Promise<void> {
  const current = (await db.meta.get(META_SETTINGS))?.value as Partial<Settings> | undefined;
  await db.meta.put({ key: META_SETTINGS, value: { ...DEFAULT_SETTINGS, ...current, ...patch } });
}
