import { request, toServiceError } from './apiClient';
import type { ServiceError } from './apiClient';
import type { WeeklyRecap } from '../types';

/** The current UTC week, computed from the ledger on read. */
export const getWeeklyRecap = async (): Promise<{
    data: WeeklyRecap | null;
    error: ServiceError | null;
}> => {
    try {
        return { data: await request<WeeklyRecap>('/recap/week'), error: null };
    } catch (error) {
        return { data: null, error: toServiceError(error) };
    }
};
