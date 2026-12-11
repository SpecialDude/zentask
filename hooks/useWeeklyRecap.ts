import { useCallback, useEffect, useRef, useState } from 'react';
import { getWeeklyRecap } from '../services/recapService';
import type { WeeklyRecap } from '../types';

/** The current week's recap; recomputed on every read, so a refresh is enough. */
export const useWeeklyRecap = (enabled: boolean = true) => {
  const [recap, setRecap] = useState<WeeklyRecap | null>(null);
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
    const { data, error: serviceError } = await getWeeklyRecap();
    if (!mountedRef.current) return;
    if (data) {
      setRecap(data);
      setError(null);
    } else {
      setError(serviceError?.message ?? 'Your recap is unavailable right now.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    void refresh();
  }, [enabled, refresh]);

  return { recap, loading, error, refresh };
};
