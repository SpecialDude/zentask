import { request, toServiceError } from './apiClient';
import type { ServiceError } from './apiClient';
import type {
    CrownState,
    LeaderboardMe,
    LeaderboardPage,
    WeeklyLadderHistory,
} from '../types';

/** Public competition surfaces, all restricted to opted-in players server-side. */
export const getCrown = async (): Promise<{ data: CrownState | null; error: ServiceError | null }> => {
    try {
        return { data: await request<CrownState>('/crown'), error: null };
    } catch (error) {
        return { data: null, error: toServiceError(error) };
    }
};

export const getGlobalLeaderboard = async (
    options: { limit?: number; offset?: number } = {}
): Promise<{ data: LeaderboardPage | null; error: ServiceError | null }> => {
    try {
        return {
            data: await request<LeaderboardPage>('/leaderboard/global', {
                query: { limit: options.limit, offset: options.offset },
            }),
            error: null,
        };
    } catch (error) {
        return { data: null, error: toServiceError(error) };
    }
};

export const getMyStanding = async (): Promise<{ data: LeaderboardMe | null; error: ServiceError | null }> => {
    try {
        return { data: await request<LeaderboardMe>('/leaderboard/me'), error: null };
    } catch (error) {
        return { data: null, error: toServiceError(error) };
    }
};

export const getWeeklyLadderHistory = async (
    weeks?: number
): Promise<{ data: WeeklyLadderHistory | null; error: ServiceError | null }> => {
    try {
        return {
            data: await request<WeeklyLadderHistory>('/weekly-ladder/history', {
                query: { weeks },
            }),
            error: null,
        };
    } catch (error) {
        return { data: null, error: toServiceError(error) };
    }
};
