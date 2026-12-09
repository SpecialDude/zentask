import React, { useEffect, useState } from 'react';
import { DailyPlanSettings, EngagementStatus, NotificationType } from '../types';
import {
  REMINDER_TIME_OPTIONS,
  fetchEngagementStatus,
  toDailyPlanSettings,
  updateDailyPlanSettings,
} from '../services/engagementService';
import {
  fetchNotificationPreferences,
  isNotificationSupported,
  checkNotificationPermission,
} from '../services/notificationService';
import { useToast } from './Toast';

const STATUS_COPY: Record<string, string> = {
  planned_today: "You've planned today — no reminder needed.",
  planned_advance: 'Tomorrow is already planned.',
  sent: 'Reminder sent.',
  pending: 'Reminder scheduled.',
  processing: 'Reminder sending.',
  expired: 'Reminder expired before it could send.',
  quiet: 'Reminder held for quiet hours.',
  disabled: 'Reminders are off.',
  duplicate: 'Reminder already sent today.',
};

function formatTime(value: string | null): string {
  if (!value) return '';
  return value.slice(0, 5);
}

const DailyReminderSettings: React.FC = () => {
  const { showToast } = useToast();
  const [settings, setSettings] = useState<DailyPlanSettings | null>(null);
  const [status, setStatus] = useState<EngagementStatus | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setIsLoading(true);
      try {
        const [prefs, engagement] = await Promise.all([
          fetchNotificationPreferences(),
          fetchEngagementStatus().catch(() => null),
        ]);
        if (cancelled) return;
        const pref = prefs.find(p => p.notification_type === NotificationType.DAILY_PLAN);
        if (pref) setSettings(toDailyPlanSettings(pref));
        setStatus(engagement);
      } catch (error) {
        console.error('Error loading daily reminder settings:', error);
        showToast('Failed to load morning reminder settings', 'error');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [showToast]);

  const save = async (updates: Partial<DailyPlanSettings>) => {
    setIsSaving(true);
    try {
      const next = await updateDailyPlanSettings(updates);
      setSettings(next);
      showToast('Morning reminder updated', 'success');
      fetchEngagementStatus()
        .then(setStatus)
        .catch(() => undefined);
    } catch (error) {
      console.error('Error updating daily reminder settings:', error);
      showToast('Failed to update the morning reminder', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 p-6">
        <p className="text-sm text-slate-500 dark:text-slate-400">Loading morning reminder…</p>
      </div>
    );
  }

  if (!settings) return null;

  const sendTime = formatTime(settings.reminder_time) || '07:30';
  const stateLabel = status ? STATUS_COPY[status.state] : undefined;
  const sentAt = status?.reminder.sent_at ? new Date(status.reminder.sent_at) : null;

  return (
    <div className="bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="font-semibold text-lg flex items-center gap-2">
            <span>☀️</span> Morning reminder
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            One gentle nudge a day with a nudge to plan. It never mentions your actual tasks
            unless you opt in below.
          </p>
        </div>
        <button
          onClick={() => save({ enabled: !settings.enabled })}
          disabled={isSaving}
          aria-label={settings.enabled ? 'Turn off the morning reminder' : 'Turn on the morning reminder'}
          className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${
            settings.enabled ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-600'
          }`}
        >
          <span
            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
              settings.enabled ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </button>
      </div>

      <div className="mt-4 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <label htmlFor="daily-reminder-time" className="text-sm text-slate-700 dark:text-slate-300">
            Send at
          </label>
          <select
            id="daily-reminder-time"
            value={sendTime}
            disabled={isSaving}
            onChange={(e) => save({ reminder_time: e.target.value })}
            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-sm disabled:opacity-50"
          >
            {REMINDER_TIME_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm text-slate-700 dark:text-slate-300">Weekends</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Keep the reminder on Saturday and Sunday.
            </p>
          </div>
          <button
            onClick={() => save({ weekend_enabled: !settings.weekend_enabled })}
            disabled={isSaving}
            aria-label={
              settings.weekend_enabled ? 'Turn off weekend reminders' : 'Send on weekends'
            }
            className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${
              settings.weekend_enabled ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-600'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                settings.weekend_enabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm text-slate-700 dark:text-slate-300">Task titles in the reminder</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Off by default so nothing sensitive shows on your lock screen. Turning this on adds
              your first open task's title to the reminder.
            </p>
          </div>
          <button
            onClick={() => save({ show_task_titles: !settings.show_task_titles })}
            disabled={isSaving}
            aria-label={
              settings.show_task_titles ? 'Hide task titles' : 'Show task titles in the reminder'
            }
            className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${
              settings.show_task_titles ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-600'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                settings.show_task_titles ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </div>

      {stateLabel && (
        <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
          {stateLabel}
          {sentAt ? ` (${sentAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})` : ''}
        </p>
      )}

      {settings.enabled && isNotificationSupported() && checkNotificationPermission() !== 'granted' && (
        <p className="mt-2 text-xs text-amber-600 dark:text-amber-400">
          Allow notifications for this device above to receive the reminder.
        </p>
      )}
    </div>
  );
};

export default DailyReminderSettings;
