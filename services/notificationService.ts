/**
 * Notification Service
 * Handles push notification subscriptions and management
 */

import { request } from './apiClient';
import { PushSubscription, NotificationPreference, WebPushSubscription, NotificationType } from '../types';

const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY;

// ==================== Device identity ====================

// One stable id per browser profile. The backend keeps one row per
// (user, device_id), so a rotated push endpoint updates that row instead of
// leaving a stale duplicate behind. localStorage survives reloads and tabs;
// when it is unavailable we fall back to an id that lasts for this page.
const DEVICE_ID_KEY = 'zentask.device_id';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

let memoryDeviceId: string | null = null;

function randomDeviceId(): string | null {
  if (typeof crypto === 'undefined') return null;
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export const getDeviceId = (): string | null => {
  if (memoryDeviceId) return memoryDeviceId;
  try {
    const stored = localStorage.getItem(DEVICE_ID_KEY);
    if (stored && UUID_PATTERN.test(stored)) {
      memoryDeviceId = stored;
      return stored;
    }
    const generated = randomDeviceId();
    if (!generated) return null;
    memoryDeviceId = generated;
    localStorage.setItem(DEVICE_ID_KEY, generated);
  } catch {
    // Private mode / blocked storage: keep the id for this page only.
    memoryDeviceId = memoryDeviceId ?? randomDeviceId();
  }
  return memoryDeviceId;
};

// ==================== Permission Management ====================

export const checkNotificationPermission = (): NotificationPermission => {
  if (!('Notification' in window)) {
    return 'denied';
  }
  return Notification.permission;
};

export const requestNotificationPermission = async (): Promise<NotificationPermission> => {
  if (!('Notification' in window)) {
    throw new Error('This browser does not support notifications');
  }

  if (!('serviceWorker' in navigator)) {
    throw new Error('This browser does not support service workers');
  }

  const permission = await Notification.requestPermission();
  return permission;
};

export const isNotificationSupported = (): boolean => {
  return 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;
};

// ==================== Service Worker Registration ====================

export const registerServiceWorker = async (): Promise<ServiceWorkerRegistration> => {
  if (!('serviceWorker' in navigator)) {
    throw new Error('Service workers are not supported');
  }

  try {
    const registration = await navigator.serviceWorker.register('/sw.js', {
      scope: '/'
    });
    
    // Push the VAPID public key to the service worker so it can handle
    // pushsubscriptionchange events (the SW cannot read build-time env vars).
    await sendVapidKeyToSw();

    console.log('Service Worker registered:', registration);
    return registration;
  } catch (error) {
    console.error('Service Worker registration failed:', error);
    throw error;
  }
};

// Send the VAPID public key to the service worker (used on pushsubscriptionchange).
export const sendVapidKeyToSw = async (): Promise<void> => {
  if (!VAPID_PUBLIC_KEY || !('serviceWorker' in navigator)) return;
  try {
    const registration = await navigator.serviceWorker.ready;
    const controller = registration.active || navigator.serviceWorker.controller;
    if (controller) {
      controller.postMessage({ type: 'SET_VAPID_KEY', key: VAPID_PUBLIC_KEY });
    }
  } catch (error) {
    console.error('Error sending VAPID key to service worker:', error);
  }
};

export const getServiceWorkerRegistration = async (): Promise<ServiceWorkerRegistration | null> => {
  if (!('serviceWorker' in navigator)) {
    return null;
  }

  try {
    return await navigator.serviceWorker.ready;
  } catch (error) {
    console.error('Error getting service worker registration:', error);
    return null;
  }
};

// ==================== Push Subscription Management ====================

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding)
    .replace(/\-/g, '+')
    .replace(/_/g, '/');

  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);

  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export const subscribeToPush = async (_userId: string): Promise<PushSubscription | null> => {
  try {
    // Check permission
    const permission = await requestNotificationPermission();
    if (permission !== 'granted') {
      throw new Error('Notification permission not granted');
    }

    // Get service worker registration
    const registration = await getServiceWorkerRegistration();
    if (!registration) {
      throw new Error('Service worker not registered');
    }

    // VAPID public key is required to create a push subscription
    if (!VAPID_PUBLIC_KEY) {
      throw new Error('VAPID public key is not configured. Add VITE_VAPID_PUBLIC_KEY to your environment.');
    }

    // Check for existing subscription
    let subscription = await registration.pushManager.getSubscription();

    // If no subscription, create one
    if (!subscription) {
      const applicationServerKey = urlBase64ToUint8Array(VAPID_PUBLIC_KEY);

      try {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: applicationServerKey
        });
      } catch (subscribeError: any) {
        // Chrome/Edge surface GCM registration limits as AbortError with this
        // exact message. A single retry often succeeds; otherwise guide the user.
        if (subscribeError?.name === 'AbortError') {
          try {
            subscription = await registration.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: applicationServerKey
            });
          } catch (retryError: any) {
            const message =
              'The browser push service is rejecting the subscription (this usually means ' +
              'the browser has too many stored push registrations). In Chrome, open ' +
              'chrome://gcm-internals or clear site data for zentask.space, then try again.';
            throw new Error(message);
          }
        } else {
          throw subscribeError;
        }
      }
    }

    // Save subscription to database (server upserts on device_id, then endpoint)
    const subscriptionJson = subscription.toJSON();
    const deviceName = getDeviceName();
    const userAgent = navigator.userAgent;
    const deviceId = getDeviceId();

    return await request<PushSubscription>('/push/subscriptions', {
      method: 'POST',
      body: {
        endpoint: subscription.endpoint,
        device_id: deviceId ?? undefined,
        p256dh_key: subscriptionJson.keys?.p256dh || '',
        auth_key: subscriptionJson.keys?.auth || '',
        device_name: deviceName,
        user_agent: userAgent,
        is_active: true,
      },
    });
  } catch (error) {
    console.error('Error subscribing to push:', error);
    throw error;
  }
};

export const unsubscribeFromPush = async (_userId: string): Promise<void> => {
  try {
    const registration = await getServiceWorkerRegistration();
    if (!registration) {
      return;
    }

    const subscription = await registration.pushManager.getSubscription();
    if (subscription) {
      const endpoint = subscription.endpoint;
      await subscription.unsubscribe();

      // Remove only this device's subscription (other devices stay enabled)
      await request(`/push/subscriptions?endpoint=${encodeURIComponent(endpoint)}`, {
        method: 'DELETE',
      });
    }

  } catch (error) {
    console.error('Error unsubscribing from push:', error);
    throw error;
  }
};

export const getActiveSubscription = async (): Promise<WebPushSubscription | null> => {
  try {
    const registration = await getServiceWorkerRegistration();
    if (!registration) {
      return null;
    }

    const subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      return null;
    }

    const subscriptionJson = subscription.toJSON();
    return {
      endpoint: subscription.endpoint,
      keys: {
        p256dh: subscriptionJson.keys?.p256dh || '',
        auth: subscriptionJson.keys?.auth || ''
      }
    };
  } catch (error) {
    console.error('Error getting active subscription:', error);
    return null;
  }
};

// ==================== Subscription Reconciliation ====================

// Detect that this device's push subscription has been rotated or invalidated
// by the push service (FCM returns 410 Gone) and repair it:
// 1. The browser endpoint differs from this device's row -> upsert so delivery
//    follows the live token (same row, thanks to the stable device id).
// 2. The device row was deactivated by a 410 ('gone') -> re-register the
//    browser subscription (fresh FCM token) and reactivate the row.
// Never auto-re-enables a row the user deliberately disabled ('user').
export const reconcilePushSubscription = async (userId: string): Promise<void> => {
  try {
    const registration = await getServiceWorkerRegistration();
    if (!registration) return;

    const activeSub = await registration.pushManager.getSubscription();
    if (!activeSub) return;

    const subs = await fetchUserSubscriptions(userId);
    const liveEndpoint = activeSub.endpoint;
    const deviceId = getDeviceId();
    const deviceRow = deviceId ? subs.find(s => s.device_id === deviceId) : undefined;
    // Legacy rows (no device_id) are still matched by endpoint.
    const liveRow = deviceRow ?? subs.find(s => s.endpoint === liveEndpoint);

    // This device is unknown to the DB -> register it.
    if (!liveRow) {
      await subscribeToPush(userId);
      return;
    }

    if (liveRow.is_active === false) {
      // A deliberate opt-out is respected until the user flips the switch.
      if (liveRow.deactivated_reason === 'user') return;
      // The stored token is dead server-side; force a fresh registration.
      try {
        await activeSub.unsubscribe();
      } catch {
        // Browser token may already be gone; ignore.
      }
      await subscribeToPush(userId);
      return;
    }

    // The browser rotated its endpoint without the pushsubscriptionchange event
    // reaching us. Re-registering updates this device's row in place.
    if (liveRow.endpoint !== liveEndpoint) {
      await subscribeToPush(userId);
    }
  } catch (error) {
    console.error('Error reconciling push subscription:', error);
  }
};

// ==================== User Subscriptions ====================

export const fetchUserSubscriptions = async (_userId: string): Promise<PushSubscription[]> => {
  try {
    return await request<PushSubscription[]>('/push/subscriptions');
  } catch (error) {
    console.error('Error fetching user subscriptions:', error);
    return [];
  }
};

export const updateSubscriptionActive = async (
  subscriptionId: string,
  isActive: boolean,
  reason?: 'user' | 'gone'
): Promise<void> => {
  try {
    await request(`/push/subscriptions/${encodeURIComponent(subscriptionId)}`, {
      method: 'PATCH',
      body: {
        is_active: isActive,
        deactivated_reason: isActive ? null : (reason ?? null),
      },
    });
  } catch (error) {
    console.error('Error updating subscription:', error);
    throw error;
  }
};

export const removeSubscription = async (subscriptionId: string): Promise<void> => {
  try {
    await request(`/push/subscriptions/${encodeURIComponent(subscriptionId)}`, {
      method: 'DELETE',
    });
  } catch (error) {
    console.error('Error removing subscription:', error);
    throw error;
  }
};

// Rename a device (or reset to the detected name with null).
export const renameSubscription = async (
  subscriptionId: string,
  deviceName: string | null
): Promise<PushSubscription> => {
  return request<PushSubscription>(`/push/subscriptions/${encodeURIComponent(subscriptionId)}`, {
    method: 'PATCH',
    body: { device_name: deviceName },
  });
};

// ==================== Notification Preferences ====================

export const fetchNotificationPreferences = async (_userId?: string): Promise<NotificationPreference[]> => {
  try {
    return await request<NotificationPreference[]>('/notification-preferences');
  } catch (error) {
    console.error('Error fetching notification preferences:', error);
    return [];
  }
};

export const updateNotificationPreference = async (
  _userId: string,
  notificationType: NotificationType,
  updates: Partial<NotificationPreference>
): Promise<void> => {
  const body: Record<string, unknown> = {};
  if (updates.enabled !== undefined) body.enabled = updates.enabled;
  if (updates.reminder_minutes !== undefined) body.reminder_minutes = updates.reminder_minutes;
  if ('quiet_hours_start' in updates) body.quiet_hours_start = updates.quiet_hours_start ?? null;
  if ('quiet_hours_end' in updates) body.quiet_hours_end = updates.quiet_hours_end ?? null;

  try {
    await request(
      `/notification-preferences/${encodeURIComponent(notificationType)}`,
      { method: 'PATCH', body }
    );
  } catch (error) {
    console.error('Error updating notification preference:', error);
    throw error;
  }
};

export const toggleNotificationType = async (
  userId: string,
  notificationType: NotificationType,
  enabled: boolean
): Promise<void> => {
  return updateNotificationPreference(userId, notificationType, { enabled });
};

export const updateQuietHours = async (
  userId: string,
  notificationType: NotificationType,
  quietHoursStart: string | null,
  quietHoursEnd: string | null
): Promise<void> => {
  return updateNotificationPreference(userId, notificationType, {
    quiet_hours_start: quietHoursStart,
    quiet_hours_end: quietHoursEnd
  });
};

export const updateReminderMinutes = async (
  userId: string,
  reminderMinutes: number
): Promise<void> => {
  return updateNotificationPreference(userId, NotificationType.TASK_REMINDER, {
    reminder_minutes: reminderMinutes
  });
};

// ==================== Test Notification ====================

export interface TestNotificationResult {
  sent: number;
  failed: number;
  /** True when the API could not deliver and a local preview was shown instead. */
  local: boolean;
}

// Delivers through the real push pipeline (same path as reminders), so it
// proves VAPID config, stored keys and the push service. `endpoint` scopes the
// test to this browser. In dev, an API without VAPID keys falls back to a local
// preview so permission and service-worker display can still be checked.
export const sendTestNotification = async (
  endpoint?: string | null
): Promise<TestNotificationResult> => {
  const permission = checkNotificationPermission();

  if (permission !== 'granted') {
    throw new Error('Notification permission not granted');
  }

  let result: { sent: number; failed: number };
  try {
    result = await request<{ sent: number; failed: number }>('/push/test', {
      method: 'POST',
      body: endpoint ? { endpoint } : {},
    });
  } catch (error) {
    if (import.meta.env.DEV) {
      await showLocalTestNotification();
      return { sent: 0, failed: 0, local: true };
    }
    throw error;
  }

  if (result.sent > 0) return { ...result, local: false };
  throw new Error(
    result.failed > 0
      ? 'The push service rejected the test. This device will refresh its subscription on the next visit.'
      : 'No active device matched the test notification.'
  );
};

async function showLocalTestNotification(): Promise<void> {
  const registration = await getServiceWorkerRegistration();
  if (!registration) {
    throw new Error('Service worker not registered');
  }

  // Use a unique tag per test: a fixed tag would silently replace the previous
  // test notification (still displayed) instead of showing a fresh popup.
  const options: NotificationOptions & { renotify?: boolean; vibrate?: number[] } = {
    body: 'This is a local preview. The server push pipeline is not configured here.',
    icon: '/icon-512.png',
    badge: '/icon-512.png',
    tag: `test-notification-${Date.now()}`,
    renotify: true,
    data: {
      type: 'test',
      url: '/'
    },
    requireInteraction: false,
    vibrate: [200, 100, 200]
  };
  await registration.showNotification('ZenTask Test Notification', options);
}

// ==================== Utility Functions ====================

function getDeviceName(): string {
  const ua = navigator.userAgent;
  
  if (/Mobile|Android|iPhone|iPad|iPod/i.test(ua)) {
    if (/iPhone/i.test(ua)) return 'iPhone';
    if (/iPad/i.test(ua)) return 'iPad';
    if (/Android/i.test(ua)) return 'Android';
    return 'Mobile Device';
  }
  
  if (/Windows/i.test(ua)) return 'Windows PC';
  if (/Mac/i.test(ua)) return 'Mac';
  if (/Linux/i.test(ua)) return 'Linux';
  
  return 'Desktop';
}

export const formatDeviceName = (userAgent: string): string => {
  if (!userAgent) return 'Unknown Device';
  
  if (/iPhone/i.test(userAgent)) return 'iPhone';
  if (/iPad/i.test(userAgent)) return 'iPad';
  if (/Android/i.test(userAgent)) return 'Android';
  if (/Windows/i.test(userAgent)) return 'Windows';
  if (/Mac/i.test(userAgent)) return 'Mac';
  if (/Linux/i.test(userAgent)) return 'Linux';
  
  return 'Unknown Device';
};

export const getRelativeTime = (dateString: string): string => {
  const date = new Date(dateString);
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  
  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  
  if (days > 0) return `${days} day${days > 1 ? 's' : ''} ago`;
  if (hours > 0) return `${hours} hour${hours > 1 ? 's' : ''} ago`;
  if (minutes > 0) return `${minutes} minute${minutes > 1 ? 's' : ''} ago`;
  return 'Just now';
};
