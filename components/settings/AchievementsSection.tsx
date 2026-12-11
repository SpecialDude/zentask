import React, { useMemo } from 'react';
import { useAchievements } from '../../hooks/useAchievements';
import type {
  AchievementCatalogueEntry,
  AchievementCategory,
  GalleryBadge,
} from '../../types';

const CATEGORY_ORDER: AchievementCategory[] = [
  'milestone',
  'rank',
  'streak',
  'pillar',
  'competition',
  'challenge',
];

const CATEGORY_META: Record<AchievementCategory, { label: string; emoji: string; accent: string }> = {
  milestone: { label: 'Completion milestones', emoji: '🏁', accent: 'from-emerald-400 to-teal-500' },
  rank: { label: 'Rank badges', emoji: '⭐', accent: 'from-purple-400 to-indigo-500' },
  streak: { label: 'Streaks', emoji: '🔥', accent: 'from-orange-400 to-rose-500' },
  pillar: { label: 'Pillars & planning', emoji: '🧩', accent: 'from-sky-400 to-blue-500' },
  competition: { label: 'Competition', emoji: '👑', accent: 'from-amber-300 to-yellow-500' },
  challenge: { label: 'Circle challenges', emoji: '🤝', accent: 'from-fuchsia-400 to-pink-500' },
};

const SOURCE_LABELS: Record<string, string> = {
  milestone: 'Milestones',
  rank: 'Rank badges',
  streak: 'Streaks',
  pillar: 'Pillars & planning',
  competition: 'Competition',
  challenge: 'Circle challenges',
  weekly: 'Weekly ladder',
  crown: 'Zen Crown',
};

const AchievementsSection: React.FC = () => {
  const { achievements, loading, error } = useAchievements();

  const earnedByKey = useMemo(
    () => new Map((achievements?.achievements ?? []).map((item) => [item.key, item])),
    [achievements]
  );

  const groups = useMemo(() => {
    const byCategory = new Map<AchievementCategory, AchievementCatalogueEntry[]>();
    for (const entry of achievements?.catalogue ?? []) {
      const list = byCategory.get(entry.category) ?? [];
      list.push(entry);
      byCategory.set(entry.category, list);
    }
    return CATEGORY_ORDER.filter((category) => byCategory.has(category)).map((category) => ({
      category,
      entries: byCategory.get(category) ?? [],
    }));
  }, [achievements]);

  const galleryGroups = useMemo(() => {
    const bySource = new Map<string, GalleryBadge[]>();
    for (const badge of achievements?.gallery ?? []) {
      const list = bySource.get(badge.source) ?? [];
      list.push(badge);
      bySource.set(badge.source, list);
    }
    return Array.from(bySource.entries());
  }, [achievements]);

  if (loading) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6">
        <p className="text-sm text-slate-500">Loading your badges…</p>
      </div>
    );
  }

  if (error || !achievements) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6">
        <p className="text-sm text-slate-500">{error ?? 'Achievements are unavailable right now.'}</p>
      </div>
    );
  }

  const total = achievements.catalogue.length;
  const earned = earnedByKey.size;
  const progress = total ? Math.round((earned * 100) / total) : 0;
  const recommendations = achievements.recommendations ?? [];

  return (
    <div className="space-y-4">
      <div className="bg-gradient-to-br from-purple-500 to-indigo-600 rounded-2xl p-5 text-white shadow-lg">
        <p className="text-[10px] font-bold uppercase tracking-widest text-purple-200">Badges earned</p>
        <p className="text-2xl font-black mt-1">
          {earned} <span className="text-sm font-bold text-purple-200">of {total}</span>
        </p>
        <div className="mt-3 h-2 bg-white/20 rounded-full overflow-hidden">
          <div className="h-full bg-white rounded-full transition-all duration-700" style={{ width: `${progress}%` }} />
        </div>
        <p className="text-xs text-purple-100 mt-2">
          Complete tasks, keep streaks and finish weekly reviews to unlock more.
        </p>
      </div>

      {recommendations.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
          <h3 className="flex items-center gap-2 font-black text-slate-800 dark:text-slate-100 mb-1">
            <span className="text-xl">🎯</span>
            Next up
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
            The badges closest to unlocking.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {recommendations.map((item) => {
              const meta = CATEGORY_META[item.category];
              return (
                <div
                  key={item.key}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-3"
                >
                  <p className="text-sm font-bold leading-tight text-slate-800 dark:text-slate-100">
                    <span className="mr-1.5">{meta.emoji}</span>
                    {item.title}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{item.description}</p>
                  <div className="mt-2 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full bg-gradient-to-r ${meta.accent} transition-all duration-700`}
                      style={{ width: `${item.progress.pct}%` }}
                    />
                  </div>
                  <p className="mt-1 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                    {item.progress.current} / {item.progress.target}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {groups.map(({ category, entries }) => {
        const meta = CATEGORY_META[category];
        return (
          <div
            key={category}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5"
          >
            <h3 className="flex items-center gap-2 font-black text-slate-800 dark:text-slate-100 mb-3">
              <span className="text-xl">{meta.emoji}</span>
              {meta.label}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {entries.map((entry) => {
                const award = earnedByKey.get(entry.key);
                return (
                  <div
                    key={entry.key}
                    className={`rounded-xl border p-3 transition-all ${
                      award
                        ? 'border-transparent bg-gradient-to-br text-white shadow-sm ' + meta.accent
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <span className={`text-xl ${award ? '' : 'grayscale opacity-40'}`}>{meta.emoji}</span>
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-sm font-bold leading-tight ${
                            award ? '' : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {entry.title}
                        </p>
                        <p
                          className={`text-xs mt-0.5 ${
                            award ? 'text-white/80' : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {entry.description}
                        </p>
                        {award && (
                          <p className="text-[10px] font-bold uppercase tracking-wider text-white/70 mt-1.5">
                            Earned {new Date(award.awarded_at).toLocaleDateString('en-US', {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                            })}
                          </p>
                        )}
                      </div>
                      {!award && <span className="text-sm opacity-50">🔒</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}

      {galleryGroups.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
          <h3 className="flex items-center gap-2 font-black text-slate-800 dark:text-slate-100 mb-1">
            <span className="text-xl">🏆</span>
            Trophy cabinet
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
            Everything you have earned, newest first — badges, weekly medals and crown reigns.
          </p>
          <div className="space-y-4">
            {galleryGroups.map(([source, badges]) => (
              <div key={source}>
                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1.5">
                  {SOURCE_LABELS[source] ?? source}
                </p>
                <ul className="space-y-1.5">
                  {badges.map((badge) => (
                    <li
                      key={`${badge.source}-${badge.key}-${badge.earned_at}`}
                      className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                          {badge.title}
                          {badge.reconstructed && (
                            <span className="ml-2 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                              reconstructed
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {badge.description}
                        </p>
                      </div>
                      <span className="flex-shrink-0 text-[11px] font-bold text-slate-400">
                        {new Date(badge.earned_at).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default AchievementsSection;
