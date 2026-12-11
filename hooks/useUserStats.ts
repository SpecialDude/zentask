import { useCallback, useEffect, useRef, useState } from 'react';
import { getMyStats } from '../services/statsService';
import type { MyStats } from '../types';

/**
 * Fetches the server's gamification stats. `refresh` re-reads after a mutation;
 * the last successful payload is kept while a refresh is in flight so the UI
 * never flickers back to empty.
 */
export const useUserStats = (enabled: boolean = true) => {
  const [stats, setStats] = useState<MyStats | null>(null);
  const [loading, setLoading] = useState(enabled);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    const { data } = await getMyStats();
    if (!mountedRef.current) return;
    if (data) setStats(data);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    void refresh();
  }, [enabled, refresh]);

  return { stats, loading, refresh };
};
