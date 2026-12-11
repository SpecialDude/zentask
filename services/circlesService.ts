import { request, toServiceError } from './apiClient';
import type { ServiceError } from './apiClient';
import type {
    CircleChallenge,
    CircleChallenges,
    CircleDetail,
    CircleFeed,
    CircleInviteResult,
    CircleJoinResult,
    CircleLeaderboard,
    CirclePendingInvite,
    CircleSummary,
    CircleWindow,
    MyCircleInvite,
} from '../types';

type Result<T> = Promise<{ data: T | null; error: ServiceError | null }>;

const call = async <T>(work: () => Promise<T>): Result<T> => {
    try {
        return { data: await work(), error: null };
    } catch (error) {
        return { data: null, error: toServiceError(error) };
    }
};

/** Circles: membership, invites, leaderboards and the daily rollup feed. */
export const listCircles = (): Result<CircleSummary[]> =>
    call(async () => (await request<{ circles: CircleSummary[] }>('/circles')).circles);

export const createCircle = (name: string, description = ''): Result<CircleSummary> =>
    call(() => request<CircleSummary>('/circles', { method: 'POST', body: { name, description } }));

export const getCircle = (circleId: string): Result<CircleDetail> =>
    call(() => request<CircleDetail>(`/circles/${circleId}`));

export const updateCircle = (
    circleId: string,
    patch: { name?: string; description?: string }
): Result<CircleSummary> =>
    call(() => request<CircleSummary>(`/circles/${circleId}`, { method: 'PATCH', body: patch }));

export const joinCircle = (code: string): Result<CircleJoinResult> =>
    call(() => request<CircleJoinResult>('/circles/join', { method: 'POST', body: { code } }));

export const listMyInvites = (): Result<MyCircleInvite[]> =>
    call(async () => (await request<{ invites: MyCircleInvite[] }>('/circles/invites')).invites);

export const acceptInvite = (token: string): Result<CircleJoinResult> =>
    call(() =>
        request<CircleJoinResult>(`/circles/invites/${encodeURIComponent(token)}/accept`, {
            method: 'POST',
        })
    );

export const listPendingInvites = (circleId: string): Result<CirclePendingInvite[]> =>
    call(async () => {
        const body = await request<{ invites: CirclePendingInvite[] }>(
            `/circles/${circleId}/invites`
        );
        return body.invites;
    });

export const inviteToCircle = (circleId: string, handle: string): Result<CircleInviteResult> =>
    call(() =>
        request<CircleInviteResult>(`/circles/${circleId}/invites`, {
            method: 'POST',
            body: { handle },
        })
    );

export const revokeInvite = (inviteId: number): Result<null> =>
    call(async () => {
        await request<null>(`/circles/invites/${inviteId}`, { method: 'DELETE' });
        return null;
    });

export const leaveCircle = (circleId: string): Result<{ archived: boolean }> =>
    call(() =>
        request<{ archived: boolean }>(`/circles/${circleId}/leave`, { method: 'POST' })
    );

export const transferCircle = (
    circleId: string,
    userId: string
): Result<{ ok: boolean; owner_id: string }> =>
    call(() =>
        request<{ ok: boolean; owner_id: string }>(`/circles/${circleId}/transfer`, {
            method: 'POST',
            body: { user_id: userId },
        })
    );

export const archiveCircle = (circleId: string): Result<CircleSummary> =>
    call(() => request<CircleSummary>(`/circles/${circleId}/archive`, { method: 'POST' }));

export const getCircleLeaderboard = (
    circleId: string,
    window: CircleWindow
): Result<CircleLeaderboard> =>
    call(() =>
        request<CircleLeaderboard>(`/circles/${circleId}/leaderboard`, { query: { window } })
    );

export const getCircleFeed = (circleId: string, days?: number): Result<CircleFeed> =>
    call(() => request<CircleFeed>(`/circles/${circleId}/feed`, { query: { days } }));

export const setCircleSharePreference = (
    circleId: string,
    shareActivityFeed: boolean
): Result<{ share_activity_feed: boolean }> =>
    call(() =>
        request<{ share_activity_feed: boolean }>(`/circles/${circleId}/members/me`, {
            method: 'PATCH',
            body: { share_activity_feed: shareActivityFeed },
        })
    );

export const getCircleChallenges = (circleId: string): Result<CircleChallenges> =>
    call(() => request<CircleChallenges>(`/circles/${circleId}/challenges`));

export const startCircleChallenge = (
    circleId: string,
    template: string,
    weeks: number
): Result<CircleChallenge> =>
    call(() =>
        request<CircleChallenge>(`/circles/${circleId}/challenges`, {
            method: 'POST',
            body: { template, weeks },
        })
    );

export const cancelCircleChallenge = (
    circleId: string,
    challengeId: string
): Result<CircleChallenge> =>
    call(() =>
        request<CircleChallenge>(`/circles/${circleId}/challenges/${challengeId}/cancel`, {
            method: 'POST',
        })
    );
