import { useCallback, useEffect, useRef, useState } from 'react';
import { getAchievements } from '../services/achievementsService';
import type { AchievementsResponse } from '../types';

/** Fetches earned badges and the catalogue once the achievements surface opens. */
export const useAchievements = (enabled: boolean = true) => {
  const [achievements, setAchievements] = useState<AchievementsResponse | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    const { data, error: serviceError } = await getAchievements();
    if (!mountedRef.current) return;
    if (data) {
      setAchievements(data);
      setError(null);
    } else {
      setError(serviceError?.message ?? 'Achievements are unavailable right now.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    void refresh();
  }, [enabled, refresh]);

  return { achievements, loading, error, refresh };
};
