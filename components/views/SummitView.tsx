import React, { useCallback, useEffect, useState } from 'react';
import {
  getCrown,
  getGlobalLeaderboard,
  getMyStanding,
  getWeeklyLadderHistory,
} from '../../services/competitionService';
import type {
  CrownState,
  LeaderboardEntry,
  LeaderboardMe,
  WeeklyLadderHistory,
} from '../../types';

const PAGE_SIZE = 25;

const initials = (name: string): string => name.slice(0, 1).toUpperCase();

const CrownBadge: React.FC<{ className?: string }> = ({ className = '' }) => (
  <span aria-label="Zen Crown holder" className={`text-amber-400 ${className}`}>
    ♛
  </span>
);

interface SummitViewProps {
  onOpenPrivacy: () => void;
}

const SummitView: React.FC<SummitViewProps> = ({ onOpenPrivacy }) => {
  const [crown, setCrown] = useState<CrownState | null>(null);
  const [standing, setStanding] = useState<LeaderboardMe | null>(null);
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [history, setHistory] = useState<WeeklyLadderHistory | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadPage = useCallback(async (nextOffset: number, append: boolean) => {
    const { data, error: pageError } = await getGlobalLeaderboard({
      limit: PAGE_SIZE,
      offset: nextOffset,
    });
    if (pageError) {
      setError(pageError.message);
      return;
    }
    if (!data) return;
    setTotal(data.total);
    setOffset(nextOffset);
    setEntries((current) => (append ? [...current, ...data.entries] : data.entries));
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    Promise.all([getCrown(), getMyStanding(), getWeeklyLadderHistory()]).then(
      ([crownResult, standingResult, historyResult]) => {
        if (cancelled) return;
        setCrown(crownResult.data);
        setStanding(standingResult.data);
        setHistory(historyResult.data);
        setLoading(false);
        const firstError = crownResult.error || standingResult.error || historyResult.error;
        if (firstError) setError(firstError.message);
      }
    );
    loadPage(0, false).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [loadPage]);

  const loadMore = async () => {
    setLoadingMore(true);
    await loadPage(offset + PAGE_SIZE, true);
    setLoadingMore(false);
  };

  const holderId = crown?.holder?.user_id ?? null;

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      <div>
        <h1 className="text-2xl lg:text-3xl font-black text-slate-800 dark:text-slate-100">The Summit</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Players who chose to compete. Your tasks never leave your account.
        </p>
      </div>

      {error && (
        <div className="bg-red-50 dark:bg-red-900/20 text-red-600 text-sm font-medium rounded-2xl p-4">
          {error}
        </div>
      )}

      {/* Zen Crown */}
      <section
        aria-label="Zen Crown"
        className="rounded-2xl p-5 sm:p-6 bg-gradient-to-br from-amber-400 via-amber-500 to-orange-500 text-white shadow-lg"
      >
        {loading ? (
          <p className="text-sm text-amber-50">Reading the crown…</p>
        ) : crown?.holder ? (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-widest text-amber-100">Zen Crown</p>
              <p className="text-2xl font-black flex items-center gap-2 mt-1">
                <span className="text-3xl">👑</span>
                <span className="truncate">{crown.holder.display_name}</span>
              </p>
              <p className="text-xs text-amber-50 mt-1">@{crown.holder.username}</p>
              <p className="text-[11px] text-amber-100 mt-1">
                {crown.holder.started_at
                  ? `Reign began ${new Date(crown.holder.started_at).toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                    })}`
                  : 'Reigning'}
                {crown.holder.estimated && ' · reconstructed at launch'}
              </p>
            </div>
            <div className="sm:text-right flex-shrink-0">
              <p className="text-[10px] font-bold uppercase tracking-widest text-amber-100">Crowned at</p>
              <p className="text-xl font-black">{crown.holder.xp_at_start} XP</p>
              <p className="text-[11px] text-amber-100">{crown.total} player{crown.total === 1 ? '' : 's'} joined</p>
            </div>
          </div>
        ) : (
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-amber-100">Zen Crown</p>
            <p className="text-lg font-black mt-1">No one holds the crown yet</p>
            <p className="text-xs text-amber-50 mt-1">
              The crown goes to the highest XP among players who joined the Summit.
            </p>
          </div>
        )}

        {crown && crown.challengers.length > 0 && (
          <div className="mt-4">
            <p className="text-[10px] font-bold uppercase tracking-widest text-amber-100 mb-1.5">
              Nearest challengers
            </p>
            <div className="flex flex-wrap gap-2">
              {crown.challengers.map((challenger) => (
                <span
                  key={challenger.username}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold"
                >
                  <span className="text-amber-100">#{challenger.position}</span>
                  {challenger.display_name}
                  <span className="text-amber-100">{challenger.xp} XP</span>
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* My standing */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
        {loading ? (
          <p className="text-sm text-slate-500">Loading your standing…</p>
        ) : standing?.joined ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Your rank</p>
              <p className="text-2xl font-black text-slate-800 dark:text-slate-100">
                {standing.rank.position !== null ? `#${standing.rank.position}` : '—'}
              </p>
              <p className="text-[11px] text-slate-500">of {standing.rank.total_users}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">This week</p>
              <p className="text-2xl font-black text-slate-800 dark:text-slate-100">{standing.week.xp} XP</p>
              <p className="text-[11px] text-slate-500">
                {standing.week.position !== null ? `#${standing.week.position} this week` : 'No XP yet this week'}
              </p>
            </div>
            <div className="col-span-2 self-center">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Weekly results stay provisional for {standing.provisional_hours} hours after the week ends, so late
                corrections still count.
              </p>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">You are competing privately</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Only you see your XP and rank. Join to appear on the leaderboard and compete for the crown.
              </p>
            </div>
            <button
              onClick={onOpenPrivacy}
              className="flex-shrink-0 px-4 py-2.5 rounded-xl bg-primary hover:bg-indigo-700 text-white text-sm font-bold transition-all"
            >
              Join the Summit
            </button>
          </div>
        )}
      </section>

      {/* Global leaderboard */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="flex items-center justify-between px-5 pt-5 pb-3">
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">Leaderboard</h3>
          <p className="text-xs text-slate-400">{total} player{total === 1 ? '' : 's'}</p>
        </div>

        {entries.length === 0 && !loading ? (
          <p className="px-5 pb-5 text-sm text-slate-500 dark:text-slate-400">
            No one has joined yet. Be the first to claim the crown.
          </p>
        ) : (
          <ol className="divide-y divide-slate-100 dark:divide-slate-800">
            {entries.map((entry) => {
              const isHolder = holderId === entry.user_id;
              return (
                <li
                  key={entry.user_id}
                  className={`flex items-center gap-3 px-5 py-3 ${isHolder ? 'bg-amber-50/70 dark:bg-amber-500/10' : ''}`}
                >
                  <span
                    className={`w-8 text-center text-sm font-black ${entry.position <= 3 ? 'text-amber-500' : 'text-slate-400'}`}
                  >
                    {entry.position}
                  </span>
                  <span
                    className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0 ${
                      isHolder
                        ? 'bg-amber-400 text-white ring-2 ring-amber-300'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {initials(entry.display_name)}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5 truncate">
                      {entry.display_name}
                      {isHolder && <CrownBadge />}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">@{entry.username}</p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="text-sm font-black text-slate-800 dark:text-slate-100">{entry.xp} XP</p>
                    <p className="text-[10px] text-slate-400">
                      E{entry.pillars.execute} · P{entry.pillars.plan} · O{entry.pillars.organise} · I
                      {entry.pillars.improve}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        )}

        {entries.length < total && (
          <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800">
            <button
              onClick={loadMore}
              disabled={loadingMore}
              className="w-full py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors disabled:opacity-50"
            >
              {loadingMore ? 'Loading…' : `Show more (${entries.length} of ${total})`}
            </button>
          </div>
        )}
      </section>

      {/* Weekly ladder history */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
        <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 mb-1">Weekly ladder</h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
          Finished weeks, newest first. Provisional weeks can still be corrected by late reversals.
        </p>

        {loading ? (
          <p className="text-sm text-slate-500">Loading history…</p>
        ) : !history || history.weeks.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No finished weeks yet. The first ladder closes Monday.
          </p>
        ) : (
          <div className="space-y-4">
            {history.weeks.map((week) => (
              <div key={week.iso_week}>
                <div className="flex items-center gap-2 mb-2">
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">{week.iso_week}</p>
                  <span className="text-[11px] text-slate-400">
                    week of {new Date(`${week.week_start}T00:00:00`).toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                    })}
                  </span>
                  {week.provisional ? (
                    <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
                      Provisional
                    </span>
                  ) : (
                    <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-green-100 text-green-700 dark:bg-green-500/20 dark:text-green-300">
                      Final
                    </span>
                  )}
                  {week.data_source === 'reconstructed' && (
                    <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                      Reconstructed
                    </span>
                  )}
                </div>
                <ol className="space-y-1">
                  {week.entries.slice(0, 3).map((entry) => (
                    <li
                      key={`${week.iso_week}-${entry.username}`}
                      className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300"
                    >
                      <span className="w-5 text-right font-bold text-slate-400">{entry.rank ?? '—'}</span>
                      <span className="truncate">{entry.display_name}</span>
                      <span className="ml-auto font-semibold text-slate-800 dark:text-slate-100">{entry.xp} XP</span>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export default SummitView;
