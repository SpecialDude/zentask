import React, { useState, useEffect } from 'react';
import { NotificationPreference, NotificationType, PushSubscription } from '../types';
import {
  checkNotificationPermission,
  isNotificationSupported,
  subscribeToPush,
  unsubscribeFromPush,
  getActiveSubscription,
  fetchNotificationPreferences,
  fetchUserSubscriptions,
  toggleNotificationType,
  updateQuietHours,
  updateReminderMinutes,
  removeSubscription,
  renameSubscription,
  updateSubscriptionActive,
  sendTestNotification,
  formatDeviceName,
  getRelativeTime,
  registerServiceWorker,
  getDeviceId
} from '../services/notificationService';
import LoadingSpinner from './LoadingSpinner';
import ConfirmationModal from './ConfirmationModal';
import DailyReminderSettings from './DailyReminderSettings';
import { useToast } from './Toast';

interface NotificationSettingsProps {
  userId: string;
}

const NotificationSettings: React.FC<NotificationSettingsProps> = ({ userId }) => {
  const { showToast } = useToast();
  const [isSupported, setIsSupported] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission>('default');
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [preferences, setPreferences] = useState<NotificationPreference[]>([]);
  const [subscriptions, setSubscriptions] = useState<PushSubscription[]>([]);
  const [currentEndpoint, setCurrentEndpoint] = useState<string | null>(null);
  const [currentDeviceId, setCurrentDeviceId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'settings' | 'devices'>('settings');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [isRenaming, setIsRenaming] = useState(false);
  const [confirmation, setConfirmation] = useState<{
    title: string;
    message: string;
    confirmText: string;
    variant: 'danger' | 'info' | 'warning';
    onConfirm: () => void;
  } | null>(null);

  // Match THIS browser to its row. device_id is stable across endpoint
  // rotations; the endpoint fallback covers rows created before device ids.
  const isCurrentDevice = (sub: PushSubscription): boolean => {
    if (currentDeviceId && sub.device_id === currentDeviceId) return true;
    return !!currentEndpoint && sub.endpoint === currentEndpoint;
  };

  // Hide pre-upgrade rows that were switched off and have no device id: they
  // can no longer identify a browser, so they could never be re-enabled.
  const visibleSubscriptions = subscriptions.filter(sub => sub.device_id || sub.is_active);

  // Load initial data
  useEffect(() => {
    loadData();
  }, [userId]);

  const loadData = async () => {
    setIsLoading(true);
    try {
      setIsSupported(isNotificationSupported());
      setPermission(checkNotificationPermission());

      if (isNotificationSupported()) {
        const [prefs, subs, activeSub] = await Promise.all([
          fetchNotificationPreferences(userId),
          fetchUserSubscriptions(userId),
          getActiveSubscription()
        ]);
        setPreferences(prefs);
        setSubscriptions(subs);
        const endpoint = activeSub?.endpoint ?? null;
        setCurrentEndpoint(endpoint);
        const deviceId = getDeviceId();
        setCurrentDeviceId(deviceId);
        // "Subscribed" reflects THIS device: it has an active row in the DB.
        const currentRow =
          (deviceId ? subs.find(s => s.device_id === deviceId) : undefined) ??
          (endpoint ? subs.find(s => s.endpoint === endpoint) : undefined);
        setIsSubscribed(!!currentRow && currentRow.is_active);
      }
    } catch (error) {
      console.error('Error loading notification data:', error);
      showToast('Failed to load notification settings', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const currentSubscriptionId = (): string | null => {
    const row =
      (currentDeviceId ? subscriptions.find(s => s.device_id === currentDeviceId) : undefined) ??
      (currentEndpoint ? subscriptions.find(s => s.endpoint === currentEndpoint) : undefined);
    return row?.id ?? null;
  };

  const handleEnableNotifications = async () => {
    setIsSaving(true);
    try {
      // Register service worker first
      await registerServiceWorker();
      
      // Subscribe to push (upserts this device's row with is_active = true)
      await subscribeToPush(userId);
      
      showToast('Notifications enabled on this device!', 'success');
      await loadData();
    } catch (error: any) {
      console.error('Error enabling notifications:', error);
      showToast(error.message || 'Failed to enable notifications', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDisableNotifications = () => {
    setConfirmation({
      title: 'Turn off notifications?',
      message: 'Notifications will be turned off on this device. Your other devices will stay on.',
      confirmText: 'Turn Off',
      variant: 'warning',
      onConfirm: performDisableNotifications
    });
  };

  const performDisableNotifications = async () => {
    setConfirmation(null);
    setIsSaving(true);
    try {
      // Deactivate this device's row (keeps it listed so it can be re-enabled)
      await updateSubscriptionActive(currentSubscriptionId() ?? '', false, 'user');
      showToast('Notifications off for this device', 'success');
      await loadData();
    } catch (error) {
      console.error('Error disabling notifications:', error);
      showToast('Failed to disable notifications', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleType = async (type: NotificationType, enabled: boolean) => {
    try {
      await toggleNotificationType(userId, type, enabled);
      setPreferences(prev =>
        prev.map(p => p.notification_type === type ? { ...p, enabled } : p)
      );
      showToast(`${getNotificationLabel(type)} ${enabled ? 'enabled' : 'disabled'}`, 'success');
    } catch (error) {
      console.error('Error toggling notification type:', error);
      showToast('Failed to update preference', 'error');
    }
  };

  const handleUpdateReminderMinutes = async (minutes: number) => {
    try {
      await updateReminderMinutes(userId, minutes);
      setPreferences(prev =>
        prev.map(p =>
          p.notification_type === NotificationType.TASK_REMINDER
            ? { ...p, reminder_minutes: minutes }
            : p
        )
      );
      showToast('Reminder time updated', 'success');
    } catch (error) {
      console.error('Error updating reminder time:', error);
      showToast('Failed to update reminder time', 'error');
    }
  };

  const handleUpdateQuietHours = async (
    type: NotificationType,
    start: string | null,
    end: string | null
  ) => {
    try {
      await updateQuietHours(userId, type, start, end);
      setPreferences(prev =>
        prev.map(p =>
          p.notification_type === type
            ? { ...p, quiet_hours_start: start, quiet_hours_end: end }
            : p
        )
      );
      showToast('Quiet hours updated', 'success');
    } catch (error) {
      console.error('Error updating quiet hours:', error);
      showToast('Failed to update quiet hours', 'error');
    }
  };

  const handleToggleDevice = async (sub: PushSubscription, isActive: boolean) => {
    try {
      // Re-enabling this browser needs a live push subscription, not just a
      // DB flag flip; register it so delivery actually resumes.
      if (isActive && isCurrentDevice(sub)) {
        await registerServiceWorker();
        await subscribeToPush(userId);
      } else {
        await updateSubscriptionActive(sub.id, isActive, isActive ? undefined : 'user');
      }
      await loadData();
      showToast(`Notifications ${isActive ? 'enabled' : 'disabled'} for ${sub.device_name || 'device'}`, 'success');
    } catch (error: any) {
      console.error('Error toggling device:', error);
      showToast(error.message || 'Failed to update device', 'error');
    }
  };

  const startRename = (sub: PushSubscription) => {
    setRenamingId(sub.id);
    setRenameDraft(sub.device_name || formatDeviceName(sub.user_agent || ''));
  };

  const cancelRename = () => {
    setRenamingId(null);
    setRenameDraft('');
  };

  const handleRenameDevice = async (sub: PushSubscription) => {
    const name = renameDraft.trim();
    setIsRenaming(true);
    try {
      const updated = await renameSubscription(sub.id, name || null);
      setSubscriptions(prev =>
        prev.map(row => (row.id === sub.id ? { ...row, device_name: updated.device_name } : row))
      );
      setRenamingId(null);
      setRenameDraft('');
      showToast(name ? 'Device renamed' : 'Device name reset', 'success');
    } catch (error) {
      console.error('Error renaming device:', error);
      showToast('Failed to rename device', 'error');
    } finally {
      setIsRenaming(false);
    }
  };

  const handleRemoveDevice = (sub: PushSubscription) => {
    setConfirmation({
      title: 'Remove device?',
      message: `${sub.device_name || 'This device'} will stop receiving notifications entirely. You can re-add it by enabling notifications on it again.`,
      confirmText: 'Remove',
      variant: 'danger',
      onConfirm: () => performRemoveDevice(sub)
    });
  };

  const performRemoveDevice = async (sub: PushSubscription) => {
    setConfirmation(null);
    try {
      if (isCurrentDevice(sub)) {
        // Removing the current device also unsubscribes this browser
        await unsubscribeFromPush(userId);
      } else {
        await removeSubscription(sub.id);
      }
      setSubscriptions(prev => prev.filter(s => s.id !== sub.id));
      showToast('Device removed', 'success');
    } catch (error) {
      console.error('Error removing device:', error);
      showToast('Failed to remove device', 'error');
    }
  };

  const handleTestNotification = async () => {
    try {
      const result = await sendTestNotification(currentEndpoint);
      showToast(
        result.local
          ? 'Shown locally — server push is not configured here'
          : 'Test notification sent through the push service!',
        result.local ? 'info' : 'success'
      );
    } catch (error: any) {
      console.error('Error sending test notification:', error);
      showToast(error.message || 'Failed to send test notification', 'error');
    }
  };

  const getNotificationLabel = (type: NotificationType): string => {
    const labels: Record<NotificationType, string> = {
      [NotificationType.TASK_REMINDER]: 'Task Reminders',
      [NotificationType.MCP_TASK_CREATED]: 'Task Created (MCP)',
      [NotificationType.MCP_TASK_UPDATED]: 'Task Updated (MCP)',
      [NotificationType.MCP_TASK_DELETED]: 'Task Deleted (MCP)',
      [NotificationType.MCP_LIST_CREATED]: 'List Created (MCP)',
      [NotificationType.MCP_LIST_UPDATED]: 'List Updated (MCP)',
      [NotificationType.MCP_LIST_DELETED]: 'List Deleted (MCP)',
      [NotificationType.MCP_CATEGORY_CREATED]: 'Category Created (MCP)',
      [NotificationType.MCP_CATEGORY_UPDATED]: 'Category Updated (MCP)',
      [NotificationType.MCP_CATEGORY_DELETED]: 'Category Deleted (MCP)',
      [NotificationType.DAILY_PLAN]: 'Morning Reminder',
      [NotificationType.CIRCLE_INVITE]: 'Circle Invites',
      [NotificationType.CIRCLE_ACTIVITY]: 'Circle Activity',
      [NotificationType.PRODUCT_UPDATES]: 'Product updates',
    };
    return labels[type] || type;
  };

  const getNotificationIcon = (type: NotificationType): string => {
    if (type === NotificationType.TASK_REMINDER) return '🔔';
    if (type === NotificationType.DAILY_PLAN) return '☀️';
    if (type === NotificationType.CIRCLE_INVITE) return '✉️';
    if (type === NotificationType.CIRCLE_ACTIVITY) return '👥';
    if (type === NotificationType.PRODUCT_UPDATES) return '📣';
    if (type.includes('task')) return '✅';
    if (type.includes('list')) return '📝';
    if (type.includes('category')) return '🏷️';
    return '📬';
  };

  if (!isSupported) {
    return (
      <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-6">
        <div className="flex items-start gap-3">
          <span className="text-2xl">⚠️</span>
          <div>
            <h3 className="font-semibold text-yellow-900 dark:text-yellow-100 mb-1">
              Notifications Not Supported
            </h3>
            <p className="text-sm text-yellow-800 dark:text-yellow-200">
              Your browser doesn't support push notifications. Try using Chrome, Firefox, Edge, or Safari (iOS 16.4+).
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <LoadingSpinner size="md" message="Loading notification settings..." />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Status */}
      <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-4 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h3 className="font-semibold text-lg">Notification Status</h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              {permission === 'granted' && isSubscribed
                ? '✅ Notifications are on for this device'
                : permission === 'denied'
                ? '❌ Notifications are blocked'
                : '⚠️ Notifications are off for this device'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isSubscribed && (
              <button
                onClick={handleTestNotification}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
              >
                Send test
              </button>
            )}
            <button
              onClick={isSubscribed ? handleDisableNotifications : handleEnableNotifications}
              disabled={isSaving || permission === 'denied'}
              className={`px-6 py-2 rounded-lg font-medium transition-colors ${
                isSubscribed
                  ? 'bg-red-600 hover:bg-red-700 text-white'
                  : 'bg-indigo-600 hover:bg-indigo-700 text-white'
              } disabled:opacity-50 disabled:cursor-not-allowed`}
            >
              {isSaving ? 'Processing...' : isSubscribed ? 'Disable' : 'Enable Notifications'}
            </button>
          </div>
        </div>

        {permission === 'denied' && (
          <div className="mt-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4">
            <p className="text-sm text-red-800 dark:text-red-200">
              <strong>Permission Blocked:</strong> You've blocked notifications for this site.
              To enable them, click the lock icon in your browser's address bar and allow notifications.
            </p>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="border-b border-slate-200 dark:border-slate-700">
            <div className="flex gap-4">
              <button
                onClick={() => setActiveTab('settings')}
                className={`pb-3 px-1 font-medium transition-colors relative ${
                  activeTab === 'settings'
                    ? 'text-indigo-600 dark:text-indigo-400'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Types
                {activeTab === 'settings' && (
                  <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-600 dark:bg-indigo-400" />
                )}
              </button>
              <button
                onClick={() => setActiveTab('devices')}
                className={`pb-3 px-1 font-medium transition-colors relative ${
                  activeTab === 'devices'
                    ? 'text-indigo-600 dark:text-indigo-400'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Devices ({visibleSubscriptions.length})
                {activeTab === 'devices' && (
                  <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-600 dark:bg-indigo-400" />
                )}
              </button>
            </div>
          </div>

          {/* Settings Tab */}
          {activeTab === 'settings' && (
            <div className="space-y-4">
              <DailyReminderSettings />
              {preferences
                .filter(pref => pref.notification_type !== NotificationType.DAILY_PLAN)
                .map(pref => (
                <div
                  key={pref.id}
                  className="bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 p-4"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-start gap-3 flex-1">
                      <span className="text-2xl">{getNotificationIcon(pref.notification_type)}</span>
                      <div className="flex-1">
                        <h4 className="font-medium">{getNotificationLabel(pref.notification_type)}</h4>
                        
                        {/* Reminder Minutes (Task Reminder only) */}
                        {pref.notification_type === NotificationType.TASK_REMINDER && (
                          <div className="mt-3">
                            <label className="text-sm text-slate-600 dark:text-slate-400 block mb-1">
                              Remind me before task starts:
                            </label>
                            <select
                              value={pref.reminder_minutes}
                              onChange={(e) => handleUpdateReminderMinutes(Number(e.target.value))}
                              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-sm"
                            >
                              <option value={5}>5 minutes</option>
                              <option value={10}>10 minutes</option>
                              <option value={15}>15 minutes</option>
                              <option value={30}>30 minutes</option>
                              <option value={60}>1 hour</option>
                            </select>
                          </div>
                        )}
                      </div>
                    </div>
                    <button
                      onClick={() => handleToggleType(pref.notification_type, !pref.enabled)}
                      role="switch"
                      aria-checked={pref.enabled}
                      aria-label={`${getNotificationLabel(pref.notification_type)} notifications`}
                      className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors ${
                        pref.enabled ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-600'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                          pref.enabled ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Devices Tab */}
          {activeTab === 'devices' && (
            <div className="space-y-3">
              {visibleSubscriptions.length === 0 ? (
                <div className="text-center py-12 text-slate-600 dark:text-slate-400">
                  No devices registered
                </div>
              ) : (
                visibleSubscriptions.map(sub => {
                  const isCurrent = isCurrentDevice(sub);
                  return (
                    <div
                      key={sub.id}
                      className={`bg-white dark:bg-slate-800 rounded-xl border p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between ${
                        sub.is_active
                          ? 'border-slate-200 dark:border-slate-700'
                          : 'border-slate-200 dark:border-slate-700 opacity-60'
                      }`}
                    >
                      <div className="min-w-0">
                        {renamingId === sub.id ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              handleRenameDevice(sub);
                            }}
                            className="flex items-center gap-2"
                          >
                            <input
                              autoFocus
                              value={renameDraft}
                              onChange={(e) => setRenameDraft(e.target.value)}
                              maxLength={80}
                              aria-label="Device name"
                              className="min-w-0 flex-1 px-2 py-1 text-sm rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700"
                            />
                            <button
                              type="submit"
                              disabled={isRenaming}
                              className="px-2.5 py-1 text-sm rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50"
                            >
                              {isRenaming ? 'Saving...' : 'Save'}
                            </button>
                            <button
                              type="button"
                              onClick={cancelRename}
                              className="px-2.5 py-1 text-sm rounded-lg border border-slate-300 dark:border-slate-600"
                            >
                              Cancel
                            </button>
                          </form>
                        ) : (
                          <h4 className="font-medium flex items-center gap-2 flex-wrap">
                            <span className="truncate">{sub.device_name || formatDeviceName(sub.user_agent || '')}</span>
                            {isCurrent && (
                              <span className="text-xs text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-900/30 px-2 py-0.5 rounded-full">
                                This device
                              </span>
                            )}
                            {!sub.is_active && (
                              <span className="text-xs text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-700 px-2 py-0.5 rounded-full">
                                Off
                              </span>
                            )}
                          </h4>
                        )}
                        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                          Added {getRelativeTime(sub.created_at)}
                        </p>
                        {sub.last_notified_at && (
                          <p className="text-xs text-slate-500 dark:text-slate-500 mt-0.5">
                            Last notification: {getRelativeTime(sub.last_notified_at)}
                          </p>
                        )}
                      </div>
                      {renamingId !== sub.id && (
                        <div className="flex items-center justify-between gap-3 sm:justify-end">
                          <button
                            onClick={() => startRename(sub)}
                            className="px-3 py-1.5 rounded-lg text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                          >
                            Rename
                          </button>
                          <button
                            onClick={() => handleToggleDevice(sub, !sub.is_active)}
                            aria-label={sub.is_active ? 'Turn off notifications' : 'Turn on notifications'}
                            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                              sub.is_active ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-600'
                            }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                                sub.is_active ? 'translate-x-6' : 'translate-x-1'
                              }`}
                            />
                          </button>
                          <button
                            onClick={() => handleRemoveDevice(sub)}
                            className="px-3 py-1.5 rounded-lg text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                          >
                            Remove
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

      {/* Confirmation Modal */}
      {confirmation && (
        <ConfirmationModal
          title={confirmation.title}
          message={confirmation.message}
          confirmText={confirmation.confirmText}
          variant={confirmation.variant}
          onConfirm={confirmation.onConfirm}
          onCancel={() => setConfirmation(null)}
        />
      )}
    </div>
  );
};

export default NotificationSettings;
