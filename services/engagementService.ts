/**
 * Daily engagement service.
 *
 * Two responsibilities:
 * - Settings/state for the morning reminder (`/engagement/status` and the
 *   `daily_plan` preference).
 * - Best-effort telemetry relay: the service worker (cross-origin from the API,
 *   cookies are SameSite=Lax) posts displayed/clicked/dismissed events to a live
 *   page, which forwards them with the normal CSRF-bearing request helper.
 *   Events are dropped when no page is open; that only costs analytics.
 */

import { request } from './apiClient';
import {
  DailyPlanSettings,
  EngagementEventInput,
  EngagementEventName,
  EngagementStatus,
  NotificationPreference,
  WeeklyReviewCompletion,
  WeeklyReviewStatus,
} from '../types';

const FLUSH_DELAY_MS = 1500;
const MAX_BATCH = 100;

export const REMINDER_TIME_OPTIONS: string[] = (() => {
  const options: string[] = [];
  for (let minutes = 6 * 60; minutes <= 11 * 60; minutes += 30) {
    options.push(
      `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
    );
  }
  return options;
})();

export function toDailyPlanSettings(pref: NotificationPreference): DailyPlanSettings {
  return {
    enabled: Boolean(pref.enabled),
    reminder_time: (pref.reminder_time || '07:30:00').slice(0, 5),
    weekend_enabled: pref.weekend_enabled !== false,
    show_task_titles: Boolean(pref.show_task_titles),
  };
}

export const fetchEngagementStatus = (date?: string): Promise<EngagementStatus> =>
  request<EngagementStatus>('/engagement/status', { query: date ? { date } : undefined });

export const updateDailyPlanSettings = async (
  updates: Partial<DailyPlanSettings>
): Promise<DailyPlanSettings> => {
  const pref = await request<NotificationPreference>('/notification-preferences/daily_plan', {
    method: 'PATCH',
    body: updates,
  });
  return toDailyPlanSettings(pref);
};

// ==================== Weekly review completion ====================

export const fetchWeeklyReviewStatus = (): Promise<WeeklyReviewStatus> =>
  request<WeeklyReviewStatus>('/engagement/weekly-review');

export const completeWeeklyReview = (input: {
  week_start?: string;
  reflection?: string;
} = {}): Promise<WeeklyReviewCompletion> =>
  request<WeeklyReviewCompletion>('/engagement/weekly-review', {
    method: 'POST',
    body: input,
  });

// ==================== Telemetry relay ====================

interface SwEngagementPayload {
  event: EngagementEventName;
  queue_id?: string | null;
  category?: string | null;
  variant_key?: string | null;
  occurred_at?: string;
}

const pending: EngagementEventInput[] = [];
let flushTimer: number | null = null;
let started = false;

const EVENT_NAMES: EngagementEventName[] = ['displayed', 'clicked', 'dismissed'];

function newEventId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function scheduleFlush(): void {
  if (flushTimer !== null) return;
  flushTimer = window.setTimeout(() => {
    flushTimer = null;
    void flushEngagementEvents();
  }, FLUSH_DELAY_MS);
}

function enqueue(payload: SwEngagementPayload): void {
  if (!payload || !EVENT_NAMES.includes(payload.event)) return;
  pending.push({
    event_id: newEventId(),
    event: payload.event,
    queue_id: payload.queue_id ?? null,
    category: payload.category ?? null,
    variant_key: payload.variant_key ?? null,
    occurred_at: payload.occurred_at || new Date().toISOString(),
  });
  scheduleFlush();
}

export async function flushEngagementEvents(): Promise<void> {
  if (flushTimer !== null) {
    window.clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (!pending.length) return;
  const batch = pending.splice(0, MAX_BATCH);
  try {
    await request('/engagement/events', { method: 'POST', body: { events: batch } });
  } catch (error) {
    // Best-effort by design: a failed relay is lost analytics, never a broken UI.
    console.warn('Engagement telemetry dropped:', error);
  }
  if (pending.length) scheduleFlush();
}

/**
 * Listen for relayed service-worker events. Returns a cleanup function.
 * Safe to call when push is unsupported: it simply does nothing.
 */
export function startEngagementTelemetry(): () => void {
  if (started || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return () => {};
  }
  started = true;

  const onMessage = (message: MessageEvent) => {
    const data = message.data;
    if (!data || data.type !== 'ENGAGEMENT_EVENT' || !data.payload) return;
    enqueue(data.payload as SwEngagementPayload);
  };
  const onHide = () => {
    void flushEngagementEvents();
  };

  navigator.serviceWorker.addEventListener('message', onMessage);
  window.addEventListener('pagehide', onHide);

  return () => {
    navigator.serviceWorker.removeEventListener('message', onMessage);
    window.removeEventListener('pagehide', onHide);
    started = false;
  };
}
