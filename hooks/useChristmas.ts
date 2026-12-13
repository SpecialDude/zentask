/**
 * Christmas season state: enabled/level preferences, live <html> classes, and
 * the user's frost level derived from server stats.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { getUser, subscribe } from '../services/authClient';
import { getMyStats } from '../services/statsService';
import {
  ChristmasLevel,
  ChristmasPrefs,
  frostLevelFor,
  readPrefs,
  seasonOf,
  writePrefs,
} from '../utils/christmas';

export interface ChristmasState {
  inSeason: boolean;
  active: boolean;
  enabled: boolean;
  level: ChristmasLevel;
  frost: number;
  setEnabled: (enabled: boolean) => void;
  setLevel: (level: ChristmasLevel) => void;
}

const THAW_CLASS = 'season-thawing';
const THAW_CLASS_MS = 2600;

export const useChristmas = (): ChristmasState => {
  const [season, setSeason] = useState<number | null>(() => seasonOf(new Date()));
  const [prefs, setPrefs] = useState<ChristmasPrefs>(() => readPrefs());
  const [frost, setFrost] = useState(0);
  const active = season !== null && prefs.enabled;
  const activeRef = useRef(active);
  const thawTimerRef = useRef<number | null>(null);

  activeRef.current = active;

  const loadFrost = useCallback(async () => {
    if (!activeRef.current || !getUser()) return;
    const { data } = await getMyStats();
    if (!activeRef.current) return;
    setFrost(data ? frostLevelFor(data.streaks.last_completed_date) : 0);
  }, []);

  // Re-check the window every minute so midnight on Dec 1 and Jan 7 flip live.
  useEffect(() => {
    const check = () => {
      const next = seasonOf(new Date());
      setSeason(next);
      setPrefs((current) => (next !== null && current.season !== next ? readPrefs() : current));
    };
    const id = window.setInterval(check, 60_000);
    return () => window.clearInterval(id);
  }, []);

  // Frost needs a session, so follow the auth store instead of probing blind.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') void loadFrost();
    };
    const unsubscribe = subscribe((session) => {
      if (session) void loadFrost();
      else setFrost(0);
    });
    void loadFrost();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      unsubscribe();
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [loadFrost]);

  useEffect(() => {
    if (active) void loadFrost();
    else setFrost(0);
  }, [active, loadFrost]);

  // A completed task thaws the workspace immediately; the refetch confirms it.
  useEffect(() => {
    const onThaw = () => {
      setFrost(0);
      document.documentElement.classList.add(THAW_CLASS);
      if (thawTimerRef.current) window.clearTimeout(thawTimerRef.current);
      thawTimerRef.current = window.setTimeout(() => {
        document.documentElement.classList.remove(THAW_CLASS);
      }, THAW_CLASS_MS);
      window.setTimeout(() => void loadFrost(), 1200);
    };
    window.addEventListener('zentask:thaw', onThaw);
    return () => {
      window.removeEventListener('zentask:thaw', onThaw);
      if (thawTimerRef.current) window.clearTimeout(thawTimerRef.current);
      document.documentElement.classList.remove(THAW_CLASS);
    };
  }, [loadFrost]);

  // Mirror the state onto <html> so CSS drives every seasonal visual.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('christmas', active);
    root.classList.toggle('christmas-full', active && prefs.level === 3);
    for (let level = 0; level <= 5; level += 1) {
      root.classList.toggle(`christmas-frost-${level}`, active && frost === level);
    }
    return () => {
      root.classList.remove('christmas', 'christmas-full');
      for (let level = 0; level <= 5; level += 1) {
        root.classList.remove(`christmas-frost-${level}`);
      }
    };
  }, [active, prefs.level, frost]);

  const update = useCallback((patch: Partial<ChristmasPrefs>) => {
    setPrefs((current) => {
      const next = { ...current, ...patch };
      writePrefs(next);
      return next;
    });
  }, []);

  return {
    inSeason: season !== null,
    active,
    enabled: prefs.enabled,
    level: prefs.level,
    frost,
    setEnabled: (enabled: boolean) => update({ enabled }),
    setLevel: (level: ChristmasLevel) => update({ level }),
  };
};
