import { useCallback, useEffect, useRef, useState } from 'react';
import { listCircles } from '../services/circlesService';
import type { CircleSummary } from '../types';

/**
 * The signed-in user's circles. The navigation only shows the Circles tab once
 * this list is non-empty, so it is fetched as soon as a session exists. The
 * last payload is kept while a refresh is in flight to avoid tab flicker.
 */
export const useCircles = (enabled: boolean) => {
  const [circles, setCircles] = useState<CircleSummary[]>([]);
  const [loading, setLoading] = useState(enabled);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    const { data } = await listCircles();
    if (!mountedRef.current) return;
    if (data) setCircles(data);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!enabled) {
      setCircles([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    void refresh();
  }, [enabled, refresh]);

  return { circles, loading, refresh };
};
