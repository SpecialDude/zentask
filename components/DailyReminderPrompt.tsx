import React, { useEffect, useState } from 'react';
import { fetchEngagementStatus, updateDailyPlanSettings } from '../services/engagementService';
import { isNotificationSupported } from '../services/notificationService';
import { useToast } from './Toast';

const DISMISSED_KEY = 'zentask.daily-reminder-prompted';

/**
 * One-time ask after the user's first successful plan (plan §10.2). The flag is
 * local: it is an onboarding nudge, not product state, so it never needs to sync.
 */
const DailyReminderPrompt: React.FC = () => {
  const { showToast } = useToast();
  const [isVisible, setIsVisible] = useState(false);
  const [reminderTime, setReminderTime] = useState('07:30');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const check = async () => {
      if (!isNotificationSupported()) return;
      if (localStorage.getItem(DISMISSED_KEY)) return;

      const status = await fetchEngagementStatus().catch(() => null);
      if (cancelled || !status) return;
      const hasPlanned = status.planned_at !== null;
      if (!hasPlanned || status.reminder.enabled) return;

      setReminderTime(status.reminder.reminder_time || '07:30');
      setIsVisible(true);
    };

    void check();
    return () => {
      cancelled = true;
    };
  }, []);

  const dismiss = () => {
    localStorage.setItem(DISMISSED_KEY, '1');
    setIsVisible(false);
  };

  const enable = async () => {
    setIsSaving(true);
    try {
      await updateDailyPlanSettings({ enabled: true });
      showToast(`Morning reminder on for ${reminderTime}`, 'success');
      dismiss();
    } catch (error) {
      console.error('Error enabling the morning reminder:', error);
      showToast('Failed to turn on the morning reminder', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  if (!isVisible) return null;

  return (
    <div className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] sm:bottom-4 left-4 right-4 sm:right-auto sm:max-w-sm z-40 animate-in slide-in-from-bottom duration-300">
      <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 p-4 flex items-start gap-3">
        <div className="w-10 h-10 bg-amber-100 dark:bg-amber-900/30 rounded-xl flex items-center justify-center flex-shrink-0 text-lg">
          ☀️
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-sm text-slate-900 dark:text-slate-100">
            Plan with a nudge?
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Get one reminder at {reminderTime} to set up your day. It only nudges when you
            haven't planned yet.
          </p>
          <div className="flex items-center gap-2 mt-3">
            <button
              onClick={enable}
              disabled={isSaving}
              className="px-3 py-1.5 bg-primary hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg transition-colors disabled:opacity-50"
            >
              {isSaving ? 'Turning on…' : 'Turn on reminder'}
            </button>
            <button
              onClick={dismiss}
              className="px-3 py-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg transition-colors"
            >
              Not now
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DailyReminderPrompt;
