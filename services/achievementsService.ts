import { request, toServiceError } from './apiClient';
import type { ServiceError } from './apiClient';
import type { AchievementsResponse } from '../types';

/** Earned badges plus the v1 catalogue, so the surface can render lock states. */
export const getAchievements = async (): Promise<{
    data: AchievementsResponse | null;
    error: ServiceError | null;
}> => {
    try {
        return { data: await request<AchievementsResponse>('/achievements'), error: null };
    } catch (error) {
        return { data: null, error: toServiceError(error) };
    }
};
