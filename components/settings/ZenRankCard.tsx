import React from 'react';
import { useUserStats } from '../../hooks/useUserStats';

const PILLARS = [
  { key: 'execute', label: 'Execute', hint: 'Task completions' },
  { key: 'plan', label: 'Plan', hint: 'Planning ahead' },
  { key: 'organise', label: 'Organise', hint: 'Categories & lists' },
  { key: 'improve', label: 'Improve', hint: 'Weekly reviews' },
] as const;

const ZenRankCard: React.FC = () => {
  const { stats, loading } = useUserStats();

  if (!stats) {
    return (
      <div className="bg-gradient-to-br from-purple-500 to-indigo-600 rounded-2xl p-5 text-white shadow-lg">
        <p className="text-[10px] font-bold uppercase tracking-widest text-purple-200">Your Zen Rank</p>
        <p className="text-sm text-purple-100 mt-3">
          {loading ? 'Loading your progress…' : 'Progress is unavailable right now. Try again shortly.'}
        </p>
      </div>
    );
  }

  const { rank, next_rank: next, milestones, pillars, rules, limits } = stats;
  const priorityRows = Object.entries(rules.task_priority_xp);
  const activities = rules.pillar_activities;

  return (
    <div className="bg-gradient-to-br from-purple-500 to-indigo-600 rounded-2xl p-5 text-white shadow-lg">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-widest text-purple-200">Your Zen Rank</p>
          <p className="text-xl font-black flex items-center gap-2 mt-1">
            {rank.emoji} {rank.title}
          </p>
          <p className="text-xs text-purple-100 mt-1">
            {stats.completed} task{stats.completed === 1 ? '' : 's'} completed · {stats.xp} XP
          </p>
          {rank.position !== null && (
            <p className="text-[10px] text-purple-200 mt-1">
              #{rank.position} of {rank.total_users}
              {rank.percentile !== undefined && ` · ahead of ${rank.percentile}%`}
            </p>
          )}
        </div>
        {next ? (
          <div className="sm:text-right flex-shrink-0">
            <p className="text-[10px] font-bold uppercase tracking-widest text-purple-200">Next up</p>
            <p className="text-sm font-bold mt-1">
              {next.emoji} {next.title}
            </p>
          </div>
        ) : (
          <p className="text-xs text-purple-100 max-w-[200px] sm:text-right">
            Highest rank achieved. Teach us your ways. 🙏
          </p>
        )}
      </div>
      {next && (
        <div className="mt-3">
          <div className="h-2 bg-white/20 rounded-full overflow-hidden">
            <div
              className="h-full bg-white rounded-full transition-all duration-700"
              style={{ width: `${rank.progress_pct}%` }}
            />
          </div>
          <p className="text-[10px] text-purple-200 mt-1.5">{next.xp_to_next} XP to go</p>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4">
        {PILLARS.map((pillar) => (
          <div key={pillar.key} className="rounded-xl bg-white/10 px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-widest text-purple-200">{pillar.label}</p>
            <p className="text-lg font-black leading-tight">{pillars[pillar.key]}</p>
            <p className="text-[10px] text-purple-200">{pillar.hint}</p>
          </div>
        ))}
      </div>

      <p className="text-[10px] text-purple-200 mt-2">
        {milestones.next !== null
          ? `${milestones.remaining} more completion${milestones.remaining === 1 ? '' : 's'} to your ${milestones.next}-task milestone`
          : 'All completion milestones reached'}
      </p>

      <details className="group mt-3 rounded-xl bg-white/10 open:bg-white/15 transition-colors">
        <summary className="cursor-pointer select-none px-3 py-2 text-xs font-bold flex items-center justify-between">
          How XP works
          <span className="text-purple-200 transition-transform group-open:rotate-180">▾</span>
        </summary>
        <div className="px-3 pb-3 space-y-3 text-[11px] text-purple-100">
          <div>
            <p className="font-bold uppercase tracking-widest text-purple-200 text-[10px] mb-1">Completing tasks</p>
            <p>
              {priorityRows
                .map(([priority, points]) => `${priority.charAt(0)}${priority.slice(1).toLowerCase()} ${points}`)
                .join(' · ')}
              {' · other '}
              {rules.task_priority_fallback_xp} XP
            </p>
          </div>
          <div>
            <p className="font-bold uppercase tracking-widest text-purple-200 text-[10px] mb-1">Plan</p>
            <p>
              +{activities.daily_planned} XP for the first plan of the day · +{activities.weekly_planned} XP for
              planning {limits.weekly_plan_min_days}+ days ahead.
            </p>
          </div>
          <div>
            <p className="font-bold uppercase tracking-widest text-purple-200 text-[10px] mb-1">Organise</p>
            <p>
              +{activities.category_established} XP per category with {limits.category_task_threshold}+ tasks (up to{' '}
              {limits.category_weekly_cap}/week) · +{activities.quick_list_established} XP per quick list with{' '}
              {limits.quick_list_item_threshold}+ items (up to {limits.quick_list_weekly_cap}/week).
            </p>
          </div>
          <div>
            <p className="font-bold uppercase tracking-widest text-purple-200 text-[10px] mb-1">Improve</p>
            <p>+{activities.weekly_review_completed} XP for finishing a weekly review.</p>
          </div>
          <div>
            <p className="font-bold uppercase tracking-widest text-purple-200 text-[10px] mb-1">Ranks</p>
            <p>
              {rules.zen_ranks
                .map((zenRank) => `${zenRank.emoji} ${zenRank.title} ${zenRank.min_xp}`)
                .join(' · ')}
            </p>
          </div>
        </div>
      </details>
    </div>
  );
};

export default ZenRankCard;
