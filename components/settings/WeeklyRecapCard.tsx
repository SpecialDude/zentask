import React from 'react';
import { useWeeklyRecap } from '../../hooks/useWeeklyRecap';

const formatDay = (iso: string): string =>
  new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

/** The current UTC week at a glance; computed from the ledger each time it opens. */
const WeeklyRecapCard: React.FC = () => {
  const { recap, loading, error } = useWeeklyRecap();

  if (loading && !recap) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6">
        <p className="text-sm text-slate-500">Loading your weekly recap…</p>
      </div>
    );
  }

  if (error || !recap) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6">
        <p className="text-sm text-slate-500">{error ?? 'Your recap is unavailable right now.'}</p>
      </div>
    );
  }

  const quiet = recap.xp === 0 && recap.completions === 0;
  const change = recap.rank.change;

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">This week</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Week of {formatDay(recap.week_start)} · updates as you go
          </p>
        </div>
        {recap.rank.now !== null && (
          <div className="text-right flex-shrink-0">
            <p className="text-lg font-black text-slate-800 dark:text-slate-100">
              #{recap.rank.now}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {change === null || change === 0
                ? 'rank'
                : change > 0
                  ? `▲ ${change} this week`
                  : `▼ ${Math.abs(change)} this week`}
            </p>
          </div>
        )}
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2">
        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 text-center">
          <p className="text-xl font-black text-slate-800 dark:text-slate-100">{recap.xp}</p>
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">XP</p>
        </div>
        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 text-center">
          <p className="text-xl font-black text-slate-800 dark:text-slate-100">{recap.completions}</p>
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Done</p>
        </div>
        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 text-center">
          <p className="text-xl font-black text-slate-800 dark:text-slate-100">{recap.active_days}</p>
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Active days</p>
        </div>
      </div>

      <div className="mt-3 space-y-1 text-xs text-slate-500 dark:text-slate-400">
        {recap.best_day && (
          <p>
            Best day: <span className="font-bold text-slate-700 dark:text-slate-200">{formatDay(recap.best_day.date)}</span>{' '}
            · {recap.best_day.xp} XP
          </p>
        )}
        {recap.current_streak > 0 && (
          <p>
            Current streak:{' '}
            <span className="font-bold text-slate-700 dark:text-slate-200">
              {recap.current_streak} day{recap.current_streak === 1 ? '' : 's'}
            </span>
          </p>
        )}
        {quiet && <p>Nothing earned yet this week — completing a task starts your recap.</p>}
      </div>

      {recap.badges.length > 0 && (
        <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1.5">
            Badges earned this week
          </p>
          <div className="flex flex-wrap gap-1.5">
            {recap.badges.map((badge) => (
              <span
                key={`${badge.key}-${badge.period_key}`}
                className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300 text-xs font-bold"
              >
                {badge.title}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default WeeklyRecapCard;
