import { request, toServiceError } from './apiClient';
import type { ServiceError } from './apiClient';
import type { MyProfile, UsernameAvailability } from '../types';

/** Identity surface: username and the public/private visibility toggles. */
export const getMyProfile = async (): Promise<{ data: MyProfile | null; error: ServiceError | null }> => {
    try {
        return { data: await request<MyProfile>('/users/me'), error: null };
    } catch (error) {
        return { data: null, error: toServiceError(error) };
    }
};

export const updateMyProfile = async (
    patch: Partial<Pick<MyProfile, 'username' | 'leaderboard_opt_in' | 'share_activity_feed'>>
): Promise<{ data: MyProfile | null; error: ServiceError | null }> => {
    try {
        return { data: await request<MyProfile>('/users/me', { method: 'PATCH', body: patch }), error: null };
    } catch (error) {
        return { data: null, error: toServiceError(error) };
    }
};

export const checkUsername = async (
    value: string
): Promise<{ data: UsernameAvailability | null; error: ServiceError | null }> => {
    try {
        return {
            data: await request<UsernameAvailability>('/usernames/check', { query: { value } }),
            error: null,
        };
    } catch (error) {
        return { data: null, error: toServiceError(error) };
    }
};
