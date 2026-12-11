import { request, toServiceError } from './apiClient';
import type { ServiceError } from './apiClient';
import type { InboxPage } from '../types';

type Result<T> = Promise<{ data: T | null; error: ServiceError | null }>;

const call = async <T>(work: () => Promise<T>): Result<T> => {
    try {
        return { data: await work(), error: null };
    } catch (error) {
        return { data: null, error: toServiceError(error) };
    }
};

/** In-app inbox: transactional notices such as circle invites. */
export const getInbox = (): Result<InboxPage> => call(() => request<InboxPage>('/notifications/inbox'));

export const markInboxRead = (id: string): Result<{ id: string; read_at: string }> =>
    call(() =>
        request<{ id: string; read_at: string }>(`/notifications/inbox/${id}/read`, {
            method: 'POST',
        })
    );

export const markInboxReadAll = (): Result<{ marked_read: number }> =>
    call(() => request<{ marked_read: number }>('/notifications/inbox/read-all', { method: 'POST' }));
