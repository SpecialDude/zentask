import React, { useEffect, useState } from 'react';
import { cancelCircleChallenge, startCircleChallenge } from '../../services/circlesService';
import { useCircleChallenges } from '../../hooks/useCircleChallenges';
import type { ChallengeMetric } from '../../types';

interface CircleChallengePanelProps {
  circleId: string;
  canManage: boolean;
}

const UNITS: Record<ChallengeMetric, string> = {
  xp: 'XP',
  completions: 'tasks',
  active_days: 'active days',
};

const formatDay = (iso: string): string =>
  new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/** One shared goal per circle: progress for everyone, the picker for the owner. */
const CircleChallengePanel: React.FC<CircleChallengePanelProps> = ({ circleId, canManage }) => {
  const { challenges, loading, refresh } = useCircleChallenges(circleId);
  const [template, setTemplate] = useState('');
  const [weeks, setWeeks] = useState(1);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);

  useEffect(() => {
    setConfirmCancel(false);
    setError(null);
    if (challenges && !template && challenges.templates.length > 0) {
      setTemplate(challenges.templates[0].key);
    }
  }, [challenges, template]);

  useEffect(() => {
    if (challenges && weeks > challenges.max_weeks) setWeeks(challenges.max_weeks);
  }, [challenges, weeks]);

  const handleStart = async () => {
    if (!template || busy) return;
    setBusy('start');
    setError(null);
    const { error: serviceError } = await startCircleChallenge(circleId, template, weeks);
    setBusy(null);
    if (serviceError) {
      setError(serviceError.message);
      return;
    }
    await refresh();
  };

  const handleCancel = async (challengeId: string) => {
    if (busy) return;
    setBusy('cancel');
    setError(null);
    const { error: serviceError } = await cancelCircleChallenge(circleId, challengeId);
    setBusy(null);
    setConfirmCancel(false);
    if (serviceError) {
      setError(serviceError.message);
      return;
    }
    await refresh();
  };

  if (loading && !challenges) {
    return (
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
        <p className="text-sm text-slate-500">Loading the circle challenge…</p>
      </section>
    );
  }

  const active = challenges?.active ?? null;
  const history = challenges?.history ?? [];

  return (
    <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">Circle challenge</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            One shared goal at a time, pooled from every member&apos;s activity.
          </p>
        </div>
      </div>

      {error && (
        <div className="mb-3 p-3 rounded-xl bg-red-50 dark:bg-red-900/20 text-red-600 text-sm font-medium">
          {error}
        </div>
      )}

      {active ? (
        <div className="space-y-3">
          <div className="rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 p-4 text-white">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-widest text-indigo-200">
                  Active · {active.days_left === 0 ? 'ends today' : `${active.days_left} days left`}
                </p>
                <p className="text-lg font-black leading-tight">{active.title}</p>
                <p className="text-sm text-indigo-100">
                  {active.progress ?? 0} of {active.target} {UNITS[active.metric]}
                </p>
              </div>
              <span className="flex-shrink-0 text-2xl font-black tabular-nums">
                {active.percent ?? 0}%
              </span>
            </div>
            <div className="mt-3 h-2.5 bg-white/20 rounded-full overflow-hidden">
              <div
                className="h-full bg-white rounded-full transition-all duration-700"
                style={{ width: `${active.percent ?? 0}%` }}
              />
            </div>
            <p className="text-[11px] text-indigo-100 mt-2">
              {formatDay(active.starts_at)} – {formatDay(active.ends_at)}
            </p>
          </div>

          {canManage && (
            <div className="flex justify-end">
              {confirmCancel ? (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setConfirmCancel(false)}
                    className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Keep it
                  </button>
                  <button
                    onClick={() => void handleCancel(active.id)}
                    disabled={busy === 'cancel'}
                    className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold hover:bg-red-700 disabled:opacity-50"
                  >
                    {busy === 'cancel' ? 'Ending…' : 'End challenge'}
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setConfirmCancel(true)}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
                >
                  End challenge
                </button>
              )}
            </div>
          )}
        </div>
      ) : canManage && challenges ? (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {challenges.templates.map((option) => {
              const selected = template === option.key;
              return (
                <button
                  key={option.key}
                  onClick={() => setTemplate(option.key)}
                  aria-pressed={selected}
                  className={`text-left rounded-xl border p-3 transition-colors ${
                    selected
                      ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
                      : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    {option.title}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {option.description}
                  </p>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mt-1.5">
                    {option.per_member_week} {option.unit} / member / week
                  </p>
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-xs font-bold uppercase tracking-widest text-slate-400">
              Length
            </label>
            <select
              value={weeks}
              onChange={(event) => setWeeks(Number(event.target.value))}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-800 dark:text-slate-100 outline-none focus:border-primary"
            >
              {Array.from({ length: challenges.max_weeks }, (_, index) => index + 1).map((count) => (
                <option key={count} value={count}>
                  {count} week{count === 1 ? '' : 's'}
                </option>
              ))}
            </select>
            <button
              onClick={() => void handleStart()}
              disabled={!template || busy === 'start'}
              className="ml-auto px-4 py-2 rounded-xl bg-primary text-white text-sm font-bold hover:bg-indigo-700 transition-colors disabled:opacity-50"
            >
              {busy === 'start' ? 'Starting…' : 'Start challenge'}
            </button>
          </div>
        </div>
      ) : (
        <p className="text-sm text-slate-500 dark:text-slate-400">
          No challenge running. The circle owner can start one for everyone.
        </p>
      )}

      {history.length > 0 && (
        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
          <p className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">Past challenges</p>
          <ul className="space-y-1.5">
            {history.map((row) => {
              const outcome = row.succeeded
                ? { text: 'Reached', className: 'text-emerald-600' }
                : row.cancelled_at
                  ? { text: 'Ended early', className: 'text-slate-500' }
                  : { text: 'Missed', className: 'text-amber-600' };
              return (
                <li
                  key={row.id}
                  className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                      {row.title}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {row.target} {UNITS[row.metric]} · ended {formatDay(row.ends_at)}
                    </p>
                  </div>
                  <span className={`flex-shrink-0 text-xs font-bold ${outcome.className}`}>
                    {outcome.text}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
};

export default CircleChallengePanel;
