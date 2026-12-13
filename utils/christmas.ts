/**
 * Christmas season rules.
 *
 * The window runs December 1 00:00 through January 6 23:59:59 in the device's
 * local time. Preferences are season-scoped so turning the theme off this year
 * does not disable it next December.
 */

export type ChristmasLevel = 1 | 3;

export interface ChristmasPrefs {
  /** December year that started this season (Jan 1-6 still belong to last year). */
  season: number;
  enabled: boolean;
  level: ChristmasLevel;
}

const STORAGE_KEY = 'zentask.christmas';
const DAY_MS = 24 * 60 * 60 * 1000;

/** Season label for a date, or null when outside the window. */
export const seasonOf = (date: Date): number | null => {
  const month = date.getMonth();
  if (month === 11) return date.getFullYear();
  if (month === 0 && date.getDate() <= 6) return date.getFullYear() - 1;
  return null;
};

export const readPrefs = (date = new Date()): ChristmasPrefs => {
  const season = seasonOf(date) ?? date.getFullYear();
  const fallback: ChristmasPrefs = { season, enabled: true, level: 1 };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<ChristmasPrefs>;
    if (parsed.season !== season) return fallback;
    return {
      season,
      enabled: parsed.enabled !== false,
      level: parsed.level === 3 ? 3 : 1,
    };
  } catch {
    return fallback;
  }
};

export const writePrefs = (prefs: ChristmasPrefs): void => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Private-mode storage can be unavailable; the in-memory prefs still apply.
  }
};

export const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Frost level 0-5 from the days since the last completed task. The server
 * stores that date in the user's own timezone, so it is already a calendar
 * date and can be compared with the device's local date.
 */
export const frostLevelFor = (
  lastCompleted: string | null | undefined,
  today = new Date()
): number => {
  if (!lastCompleted) return 0;
  const parts = lastCompleted.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return 0;
  const [year, month, day] = parts;
  const last = new Date(year, month - 1, day);
  const now = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const days = Math.round((now.getTime() - last.getTime()) / DAY_MS);
  if (days <= 0) return 0;
  if (days === 1) return 1;
  if (days === 2) return 2;
  if (days <= 4) return 3;
  if (days <= 6) return 4;
  return 5;
};
