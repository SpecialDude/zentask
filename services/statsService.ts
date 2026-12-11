import { request, toServiceError } from './apiClient';
import type { ServiceError } from './apiClient';
import type { MyStats } from '../types';

/** Server-authoritative personal progress: XP ledger, streaks, rank, milestones. */
export const getMyStats = async (): Promise<{ data: MyStats | null; error: ServiceError | null }> => {
    try {
        return { data: await request<MyStats>('/users/me/stats'), error: null };
    } catch (error) {
        return { data: null, error: toServiceError(error) };
    }
};
