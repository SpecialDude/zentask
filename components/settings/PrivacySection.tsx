import React, { useEffect, useMemo, useState } from 'react';
import { useDebounce } from '../../hooks/useDebounce';
import { checkUsername, getMyProfile, updateMyProfile } from '../../services/identityService';
import type { MyProfile, UsernameAvailability } from '../../types';

const formatDate = (iso: string | null): string =>
  iso ? new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '';

const PrivacySection: React.FC = () => {
  const [profile, setProfile] = useState<MyProfile | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [username, setUsername] = useState('');
  const [check, setCheck] = useState<UsernameAvailability | null>(null);
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    getMyProfile().then(({ data, error }) => {
      if (cancelled) return;
      if (error) {
        setLoadError(error.message);
        return;
      }
      if (data) {
        setProfile(data);
        setUsername(data.username ?? '');
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const debouncedUsername = useDebounce(username, 400);
  const cooldownUntil = profile?.can_change_username_at ? new Date(profile.can_change_username_at) : null;
  const cooldownActive = cooldownUntil !== null && cooldownUntil.getTime() > Date.now();
  const changed = profile !== null && (profile.username ?? '') !== username.trim().toLowerCase();

  useEffect(() => {
    let cancelled = false;
    const value = debouncedUsername.trim().toLowerCase();
    if (!value || !changed) {
      setCheck(null);
      return;
    }
    setChecking(true);
    checkUsername(value).then(({ data, error }) => {
      if (cancelled) return;
      setChecking(false);
      if (error) {
        setCheck({ username: value, available: false, reason: null });
        return;
      }
      setCheck(data);
    });
    return () => {
      cancelled = true;
    };
  }, [debouncedUsername, changed]);

  const canSaveUsername = useMemo(
    () => changed && !cooldownActive && check?.available === true && !saving,
    [changed, cooldownActive, check, saving]
  );

  const saveUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSaveUsername) return;
    setSaving(true);
    setMessage(null);
    const { data, error } = await updateMyProfile({ username: username.trim().toLowerCase() });
    setSaving(false);
    if (error) {
      setMessage({ type: 'error', text: error.message });
      return;
    }
    if (data) {
      setProfile(data);
      setUsername(data.username ?? '');
      setMessage({ type: 'success', text: 'Username updated.' });
    }
  };

  const setToggle = async (patch: { leaderboard_opt_in?: boolean; share_activity_feed?: boolean }) => {
    setMessage(null);
    const { data, error } = await updateMyProfile(patch);
    if (error) {
      setMessage({ type: 'error', text: error.message });
      return;
    }
    if (data) setProfile(data);
  };

  if (loadError) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 text-sm text-red-600">
        {loadError}
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 text-sm text-slate-500">
        Loading your privacy settings…
      </div>
    );
  }

  const checkTone = check
    ? check.available
      ? 'text-green-600'
      : check.reason === 'taken'
        ? 'text-amber-600'
        : 'text-red-600'
    : '';
  const checkText = check
    ? check.available
      ? 'Available'
      : check.reason === 'taken'
        ? 'Already taken'
        : 'Not a valid username'
    : '';

  return (
    <div className="space-y-4">
      {message && (
        <div
          className={`p-3 rounded-xl text-sm font-medium ${message.type === 'success'
            ? 'bg-green-50 dark:bg-green-900/20 text-green-600'
            : 'bg-red-50 dark:bg-red-900/20 text-red-600'
            }`}
        >
          {message.text}
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
        <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 mb-1">Username</h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
          Your public name on the Summit leaderboard, the Zen Crown and the weekly ladder. 3–20 characters: letters,
          numbers, dots and underscores.
        </p>

        <form onSubmit={saveUsername} className="space-y-3">
          <div>
            <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">
              Username
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              disabled={cooldownActive}
              className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
              placeholder="quiet.otter"
            />
            <div className="flex items-center justify-between mt-1.5 min-h-[18px]">
              <p className={`text-xs font-medium ${checkTone}`}>{changed && (checking ? 'Checking…' : checkText)}</p>
              {cooldownActive && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Next change on {formatDate(profile.can_change_username_at)}
                </p>
              )}
            </div>
          </div>
          <button
            type="submit"
            disabled={!canSaveUsername}
            className="w-full py-3 bg-primary hover:bg-indigo-700 text-white font-bold rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {saving ? 'Saving…' : 'Update Username'}
          </button>
          <p className="text-[11px] text-slate-400">
            Usernames can change once every {profile.username_cooldown_days} days. Your previous name stays reserved
            for you for {profile.username_grace_days} days.
          </p>
        </form>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
        <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 mb-1">Summit leaderboard</h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
          Joining is optional. Who can see what:
        </p>

        <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 mb-4">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
              <tr>
                <th className="text-left font-bold px-3 py-2">What</th>
                <th className="font-bold px-3 py-2">Private (default)</th>
                <th className="font-bold px-3 py-2">Joined</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-600 dark:text-slate-300">
              <tr>
                <td className="px-3 py-2">Username</td>
                <td className="px-3 py-2 text-center">Only you</td>
                <td className="px-3 py-2 text-center">Public</td>
              </tr>
              <tr>
                <td className="px-3 py-2">Total XP &amp; pillar split</td>
                <td className="px-3 py-2 text-center">Only you</td>
                <td className="px-3 py-2 text-center">Public</td>
              </tr>
              <tr>
                <td className="px-3 py-2">Zen Crown &amp; weekly ladder</td>
                <td className="px-3 py-2 text-center">Not eligible</td>
                <td className="px-3 py-2 text-center">Eligible</td>
              </tr>
              <tr>
                <td className="px-3 py-2">Task titles &amp; notes</td>
                <td className="px-3 py-2 text-center">Never shared</td>
                <td className="px-3 py-2 text-center">Never shared</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              {profile.leaderboard_opt_in ? 'You are on the Summit' : 'You are private'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {profile.leaderboard_opt_in
                ? 'Your username and XP are visible to other players.'
                : 'Only you can see your XP and rank.'}
            </p>
          </div>
          <button
            onClick={() => setToggle({ leaderboard_opt_in: !profile.leaderboard_opt_in })}
            className={`flex-shrink-0 px-4 py-2 rounded-xl text-sm font-bold transition-all ${profile.leaderboard_opt_in
              ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              : 'bg-primary text-white hover:bg-indigo-700'
              }`}
          >
            {profile.leaderboard_opt_in ? 'Leave' : 'Join'}
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">Share activity feed</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Let other players see when you hit milestones and win the crown.
            </p>
          </div>
          <button
            onClick={() => setToggle({ share_activity_feed: !profile.share_activity_feed })}
            role="switch"
            aria-checked={profile.share_activity_feed}
            className={`relative w-12 h-7 rounded-full transition-colors flex-shrink-0 ${profile.share_activity_feed ? 'bg-primary' : 'bg-slate-300 dark:bg-slate-700'
              }`}
          >
            <span
              className={`absolute top-1 w-5 h-5 rounded-full bg-white shadow transition-all ${profile.share_activity_feed ? 'left-6' : 'left-1'
                }`}
            />
          </button>
        </div>
      </div>
    </div>
  );
};

export default PrivacySection;
