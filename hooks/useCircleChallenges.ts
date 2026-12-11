import { useCallback, useEffect, useRef, useState } from 'react';
import { getCircleChallenges } from '../services/circlesService';
import type { CircleChallenges } from '../types';

/** One circle's active challenge, history and the owner's template picker data. */
export const useCircleChallenges = (circleId: string | null) => {
  const [challenges, setChallenges] = useState<CircleChallenges | null>(null);
  const [loading, setLoading] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    if (!circleId) {
      setChallenges(null);
      return;
    }
    setLoading(true);
    const { data } = await getCircleChallenges(circleId);
    if (!mountedRef.current) return;
    if (data) setChallenges(data);
    setLoading(false);
  }, [circleId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { challenges, loading, refresh };
};
