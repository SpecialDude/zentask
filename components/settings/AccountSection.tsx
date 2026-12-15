import React, { useEffect, useMemo, useState } from 'react';
import { updateUser } from '../../services/authClient';
import { getBrowserTimeZone } from '../../utils';

interface AccountSectionProps {
  userEmail: string;
  userName: string;
  timeZone?: string;
  onNameUpdate: (name: string) => void;
}

const FALLBACK_TIME_ZONES = [
  'UTC',
  'Africa/Accra',
  'Africa/Cairo',
  'Africa/Johannesburg',
  'Africa/Lagos',
  'Africa/Nairobi',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/New_York',
  'America/Sao_Paulo',
  'America/Toronto',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Shanghai',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
  'Europe/Amsterdam',
  'Europe/Berlin',
  'Europe/London',
  'Europe/Madrid',
  'Europe/Paris',
  'Pacific/Auckland',
];

const getTimeZoneOptions = (current: string): string[] => {
  let zones: string[] = [];
  try {
    const intl = Intl as unknown as { supportedValuesOf?: (key: string) => string[] };
    zones = intl.supportedValuesOf?.('timeZone') ?? [];
  } catch {
    zones = [];
  }
  if (!zones.length) zones = [...FALLBACK_TIME_ZONES];
  if (!zones.includes('UTC')) zones = ['UTC', ...zones];
  if (current && !zones.includes(current)) zones = [...zones, current];
  return zones;
};

const AccountSection: React.FC<AccountSectionProps> = ({ userEmail, userName, timeZone, onNameUpdate }) => {
  const [displayName, setDisplayName] = useState(userName);
  const [nameLoading, setNameLoading] = useState(false);
  const [nameMessage, setNameMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [selectedTimeZone, setSelectedTimeZone] = useState(timeZone || getBrowserTimeZone());
  const [timeZoneLoading, setTimeZoneLoading] = useState(false);
  const [timeZoneMessage, setTimeZoneMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const deviceTimeZone = useMemo(() => getBrowserTimeZone(), []);
  const timeZoneOptions = useMemo(() => getTimeZoneOptions(selectedTimeZone), [selectedTimeZone]);

  useEffect(() => {
    if (timeZone) setSelectedTimeZone(timeZone);
  }, [timeZone]);

  const timeZonePreview = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('en-US', {
        timeZone: selectedTimeZone,
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      }).format(new Date());
    } catch {
      return '';
    }
  }, [selectedTimeZone]);

  const handleTimeZoneUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setTimeZoneMessage(null);
    if (!selectedTimeZone || selectedTimeZone === timeZone) return;

    setTimeZoneLoading(true);
    try {
      await updateUser({ timezone: selectedTimeZone });
      setTimeZoneMessage({
        type: 'success',
        text: 'Timezone updated. Pending reminders were moved to this timezone.',
      });
    } catch (err: any) {
      setTimeZoneMessage({ type: 'error', text: err.message || 'Failed to update timezone' });
    } finally {
      setTimeZoneLoading(false);
    }
  };

  const handleNameUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setNameMessage(null);

    if (!displayName.trim()) {
      setNameMessage({ type: 'error', text: 'Name cannot be empty' });
      return;
    }

    setNameLoading(true);
    try {
      await updateUser({ display_name: displayName.trim() });
      onNameUpdate(displayName.trim());
      setNameMessage({ type: 'success', text: 'Name updated successfully!' });
    } catch (err: any) {
      setNameMessage({ type: 'error', text: err.message || 'Failed to update name' });
    } finally {
      setNameLoading(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordMessage(null);

    if (newPassword !== confirmPassword) {
      setPasswordMessage({ type: 'error', text: 'New passwords do not match' });
      return;
    }

    if (newPassword.length < 6) {
      setPasswordMessage({ type: 'error', text: 'Password must be at least 6 characters' });
      return;
    }

    setPasswordLoading(true);
    try {
      await updateUser({ password: newPassword });
      setPasswordMessage({ type: 'success', text: 'Password updated successfully!' });
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      setPasswordMessage({ type: 'error', text: err.message || 'Failed to update password' });
    } finally {
      setPasswordLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
        <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 mb-4">Profile</h3>

        <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-4 mb-4">
          <p className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-1">Email</p>
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300 break-all">{userEmail}</p>
        </div>

        {nameMessage && (
          <div
            className={`p-3 rounded-xl mb-4 text-sm font-medium ${nameMessage.type === 'success'
              ? 'bg-green-50 dark:bg-green-900/20 text-green-600'
              : 'bg-red-50 dark:bg-red-900/20 text-red-600'
              }`}
          >
            {nameMessage.text}
          </div>
        )}

        <form onSubmit={handleNameUpdate} className="space-y-3">
          <div>
            <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">
              Display Name
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              placeholder="Enter your name"
            />
          </div>
          <button
            type="submit"
            disabled={nameLoading || displayName === userName}
            className="w-full py-3 bg-primary hover:bg-indigo-700 text-white font-bold rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {nameLoading ? 'Updating…' : 'Update Name'}
          </button>
        </form>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
        <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 mb-1">Timezone</h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
          Your days and reminder times follow this timezone. Timestamps are stored in UTC and converted when shown to you.
        </p>

        {timeZoneMessage && (
          <div
            className={`p-3 rounded-xl mb-4 text-sm font-medium ${timeZoneMessage.type === 'success'
              ? 'bg-green-50 dark:bg-green-900/20 text-green-600'
              : 'bg-red-50 dark:bg-red-900/20 text-red-600'
              }`}
          >
            {timeZoneMessage.text}
          </div>
        )}

        <form onSubmit={handleTimeZoneUpdate} className="space-y-3">
          <div>
            <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">
              Timezone
            </label>
            <select
              value={selectedTimeZone}
              onChange={(e) => setSelectedTimeZone(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            >
              {timeZoneOptions.map((zone) => (
                <option key={zone} value={zone}>
                  {zone}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-slate-800 px-4 py-3">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Current time there</p>
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">{timeZonePreview || '—'}</p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedTimeZone(deviceTimeZone)}
              className="text-xs font-semibold text-primary hover:bg-primary/10 px-3 py-2 rounded-lg transition-colors"
            >
              Use device timezone ({deviceTimeZone})
            </button>
          </div>

          <button
            type="submit"
            disabled={timeZoneLoading || selectedTimeZone === timeZone}
            className="w-full py-3 bg-primary hover:bg-indigo-700 text-white font-bold rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {timeZoneLoading ? 'Updating…' : 'Update Timezone'}
          </button>
        </form>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
        <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 mb-4">Change Password</h3>

        {passwordMessage && (
          <div
            className={`p-3 rounded-xl mb-4 text-sm font-medium ${passwordMessage.type === 'success'
              ? 'bg-green-50 dark:bg-green-900/20 text-green-600'
              : 'bg-red-50 dark:bg-red-900/20 text-red-600'
              }`}
          >
            {passwordMessage.text}
          </div>
        )}

        <form onSubmit={handlePasswordChange} className="space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">
              New Password
            </label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              placeholder="Enter new password"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">
              Confirm New Password
            </label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              placeholder="Confirm new password"
              required
            />
          </div>
          <button
            type="submit"
            disabled={passwordLoading}
            className="w-full py-3 bg-primary hover:bg-indigo-700 text-white font-bold rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {passwordLoading ? 'Updating…' : 'Update Password'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default AccountSection;
