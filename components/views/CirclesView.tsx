import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  archiveCircle,
  getCircle,
  getCircleFeed,
  getCircleLeaderboard,
  inviteToCircle,
  leaveCircle,
  listPendingInvites,
  revokeInvite,
  setCircleSharePreference,
  transferCircle,
} from '../../services/circlesService';
import type {
  CircleDetail,
  CircleFeed,
  CircleLeaderboard,
  CirclePendingInvite,
  CircleSummary,
  CircleWindow,
} from '../../types';
import CircleChallengePanel from './CircleChallengePanel';
import { addDaysToDateStr, getTodayStr } from '../../utils';

interface CirclesViewProps {
  circles: CircleSummary[];
  selectedCircleId: string | null;
  currentUserId?: string;
  onSelectCircle: (circleId: string) => void;
  onCirclesChanged: () => void;
  onOpenSettings: () => void;
}

type Notice = { type: 'success' | 'error'; text: string };

const WINDOWS: Array<{ key: CircleWindow; label: string }> = [
  { key: 'day', label: 'Today' },
  { key: 'week', label: 'This week' },
  { key: 'all', label: 'All-time' },
];

const MEDALS: Record<string, string> = { gold: '🥇', silver: '🥈', bronze: '🥉' };

const dayLabel = (iso: string): string => {
  const today = getTodayStr();
  if (iso === today) return 'Today';
  const yesterday = addDaysToDateStr(today, -1);
  if (iso === yesterday) return 'Yesterday';
  return new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
};

const CirclesView: React.FC<CirclesViewProps> = ({
  circles,
  selectedCircleId,
  currentUserId,
  onSelectCircle,
  onCirclesChanged,
  onOpenSettings,
}) => {
  const [detail, setDetail] = useState<CircleDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [boardWindow, setBoardWindow] = useState<CircleWindow>('week');
  const [leaderboard, setLeaderboard] = useState<CircleLeaderboard | null>(null);
  const [feed, setFeed] = useState<CircleFeed | null>(null);
  const [pendingInvites, setPendingInvites] = useState<CirclePendingInvite[]>([]);
  const [notice, setNotice] = useState<Notice | null>(null);

  const [inviteHandle, setInviteHandle] = useState('');
  const [inviting, setInviting] = useState(false);
  const [transferTarget, setTransferTarget] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmArchive, setConfirmArchive] = useState(false);

  const selectedCircle = useMemo(
    () => circles.find((circle) => circle.id === selectedCircleId) ?? null,
    [circles, selectedCircleId]
  );

  const loadDetail = useCallback(async () => {
    if (!selectedCircleId) {
      setDetail(null);
      return;
    }
    setLoadingDetail(true);
    const { data, error } = await getCircle(selectedCircleId);
    setLoadingDetail(false);
    if (error) {
      setDetailError(error.message);
      setDetail(null);
      return;
    }
    setDetailError(null);
    if (data) {
      setDetail(data);
      if (data.can_manage) {
        const pending = await listPendingInvites(data.id);
        setPendingInvites(pending.data ?? []);
      } else {
        setPendingInvites([]);
      }
    }
  }, [selectedCircleId]);

  const loadSidePanels = useCallback(async () => {
    if (!selectedCircleId) {
      setLeaderboard(null);
      setFeed(null);
      return;
    }
    const [boardResult, feedResult] = await Promise.all([
      getCircleLeaderboard(selectedCircleId, boardWindow),
      getCircleFeed(selectedCircleId),
    ]);
    if (boardResult.data) setLeaderboard(boardResult.data);
    if (feedResult.data) setFeed(feedResult.data);
  }, [selectedCircleId, boardWindow]);

  useEffect(() => {
    setNotice(null);
    setConfirmArchive(false);
    setDetail(null);
    void loadDetail();
  }, [loadDetail]);

  useEffect(() => {
    void loadSidePanels();
  }, [loadSidePanels]);

  const refreshAll = async () => {
    onCirclesChanged();
    await Promise.all([loadDetail(), loadSidePanels()]);
  };

  const copyShareLink = async (circle: CircleDetail) => {
    const link = `${window.location.origin}${circle.share_path}`;
    try {
      await navigator.clipboard.writeText(link);
      setNotice({ type: 'success', text: 'Invite link copied.' });
    } catch {
      setNotice({ type: 'error', text: `Copy this link: ${link}` });
    }
  };

  const handleInvite = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!detail || inviting || !inviteHandle.trim()) return;
    setInviting(true);
    setNotice(null);
    const { data, error } = await inviteToCircle(detail.id, inviteHandle.trim());
    setInviting(false);
    if (error) {
      setNotice({ type: 'error', text: error.message });
      return;
    }
    if (data) {
      setInviteHandle('');
      setNotice({
        type: 'success',
        text:
          data.channel === 'email'
            ? 'Invite emailed. They will also see it in their inbox.'
            : `Invite sent to @${data.username ?? 'them'}.`,
      });
      const pending = await listPendingInvites(detail.id);
      setPendingInvites(pending.data ?? []);
    }
  };

  const handleRevoke = async (inviteId: number) => {
    setBusy(`revoke-${inviteId}`);
    const { error } = await revokeInvite(inviteId);
    setBusy(null);
    if (error) {
      setNotice({ type: 'error', text: error.message });
      return;
    }
    setPendingInvites((current) => current.filter((invite) => invite.invite_id !== inviteId));
  };

  const handleShareToggle = async () => {
    if (!detail || !feed || busy) return;
    const next = !feed.share_activity_feed;
    setBusy('share');
    const { data, error } = await setCircleSharePreference(detail.id, next);
    setBusy(null);
    if (error) {
      setNotice({ type: 'error', text: error.message });
      return;
    }
    if (data) setFeed({ ...feed, share_activity_feed: data.share_activity_feed });
    await loadSidePanels();
  };

  const handleTransfer = async () => {
    if (!detail || !transferTarget || busy) return;
    setBusy('transfer');
    setNotice(null);
    const { error } = await transferCircle(detail.id, transferTarget);
    setBusy(null);
    if (error) {
      setNotice({ type: 'error', text: error.message });
      return;
    }
    setTransferTarget('');
    setNotice({ type: 'success', text: 'Ownership transferred.' });
    await refreshAll();
  };

  const handleArchive = async () => {
    if (!detail || busy) return;
    setBusy('archive');
    setNotice(null);
    const { error } = await archiveCircle(detail.id);
    setBusy(null);
    if (error) {
      setNotice({ type: 'error', text: error.message });
      return;
    }
    setConfirmArchive(false);
    setNotice({ type: 'success', text: 'Circle archived.' });
    await refreshAll();
  };

  const handleLeave = async () => {
    if (!detail || busy) return;
    setBusy('leave');
    setNotice(null);
    const { data, error } = await leaveCircle(detail.id);
    setBusy(null);
    if (error) {
      setNotice({ type: 'error', text: error.message });
      return;
    }
    onCirclesChanged();
    onSelectCircle('');
    setNotice({
      type: 'success',
      text: data?.archived ? 'You left and the empty circle was archived.' : 'You left the circle.',
    });
  };

  if (circles.length === 0) {
    return (
      <div className="max-w-3xl mx-auto">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center">
          <p className="text-4xl mb-3">👥</p>
          <h1 className="text-xl font-black text-slate-800 dark:text-slate-100">No circles yet</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-2 max-w-md mx-auto">
            Circles are small groups for the people you plan alongside. Create one or join with a
            code from Settings.
          </p>
          <button
            onClick={onOpenSettings}
            className="mt-5 px-5 py-2.5 rounded-xl bg-primary text-white text-sm font-bold hover:bg-indigo-700 transition-colors"
          >
            Set up a circle
          </button>
        </div>
      </div>
    );
  }

  const members = detail?.members ?? [];
  const transferCandidates = members.filter(
    (member) => member.role !== 'owner' && member.user_id !== currentUserId
  );
  const canLeave = detail && !detail.archived_at && detail.role !== null;
  const leaveBlocked = detail?.role === 'owner' && members.length > 1;

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl lg:text-3xl font-black text-slate-800 dark:text-slate-100">Circles</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Daily rollups and friendly rankings. Task titles never leave your account.
          </p>
        </div>
        <button
          onClick={onOpenSettings}
          className="self-start px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
        >
          Manage circles
        </button>
      </div>

      {/* Circle switcher */}
      <div className="flex gap-2 overflow-x-auto pb-1 custom-scrollbar">
        {circles.map((circle) => {
          const isActive = circle.id === selectedCircleId;
          return (
            <button
              key={circle.id}
              onClick={() => onSelectCircle(circle.id)}
              aria-current={isActive ? 'true' : undefined}
              className={`flex-shrink-0 px-4 py-2 rounded-xl border text-sm font-bold transition-colors ${
                isActive
                  ? 'bg-primary text-white border-primary shadow-lg shadow-primary/20'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              {circle.name}
              <span className={`ml-2 text-xs ${isActive ? 'text-white/70' : 'text-slate-400'}`}>
                {circle.member_count}
              </span>
            </button>
          );
        })}
      </div>

      {notice && (
        <div
          className={`p-3 rounded-xl text-sm font-medium ${
            notice.type === 'success'
              ? 'bg-green-50 dark:bg-green-900/20 text-green-600'
              : 'bg-red-50 dark:bg-red-900/20 text-red-600'
          }`}
        >
          {notice.text}
        </div>
      )}

      {detailError && (
        <div className="bg-red-50 dark:bg-red-900/20 text-red-600 text-sm font-medium rounded-2xl p-4">
          {detailError}
        </div>
      )}

      {!selectedCircle && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 text-sm text-slate-500">
          Pick a circle above to see its leaderboard and activity.
        </div>
      )}

      {selectedCircle && (
        <>
          {/* Circle header */}
          <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
            {loadingDetail && !detail ? (
              <p className="text-sm text-slate-500">Loading {selectedCircle.name}…</p>
            ) : detail ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-xl font-black text-slate-800 dark:text-slate-100">
                      {detail.name}
                      {detail.archived_at && (
                        <span className="ml-2 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                          Archived
                        </span>
                      )}
                    </h2>
                    {detail.description && (
                      <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{detail.description}</p>
                    )}
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {detail.member_count} of {detail.member_cap} members
                      {detail.role === 'owner' ? ' · you own it' : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-mono text-sm tracking-widest text-slate-700 dark:text-slate-200">
                      {detail.join_code}
                    </span>
                    <button
                      onClick={() => void copyShareLink(detail)}
                      className="px-3 py-2 rounded-xl bg-primary/10 text-primary text-xs font-bold hover:bg-primary/20 transition-colors"
                    >
                      Copy invite link
                    </button>
                  </div>
                </div>
              </div>
            ) : null}
          </section>

          {detail && (
            <CircleChallengePanel
              circleId={detail.id}
              canManage={detail.can_manage && !detail.archived_at}
            />
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            {/* Leaderboard */}
            <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3 mb-3">
                <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">Leaderboard</h3>
                <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5">
                  {WINDOWS.map((option) => (
                    <button
                      key={option.key}
                      onClick={() => setBoardWindow(option.key)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                        boardWindow === option.key
                          ? 'bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 shadow-sm'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>
              {leaderboard && leaderboard.entries.length > 0 ? (
                <ul className="space-y-1.5">
                  {leaderboard.entries.map((entry) => {
                    const isMe = currentUserId !== undefined && entry.user_id === currentUserId;
                    return (
                      <li
                        key={entry.user_id}
                        className={`flex items-center gap-3 rounded-xl px-3 py-2 ${
                          isMe ? 'bg-primary/5 border border-primary/20' : 'bg-slate-50 dark:bg-slate-800/60'
                        }`}
                      >
                        <span className="w-7 text-center text-sm font-black text-slate-500 dark:text-slate-400">
                          {entry.badge ? MEDALS[entry.badge] : entry.rank}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                            {entry.display_name}
                            {isMe ? ' · you' : ''}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">@{entry.username}</p>
                        </div>
                        <div className="text-right flex-shrink-0">
                          <p className="text-sm font-black text-slate-800 dark:text-slate-100">{entry.xp} XP</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {entry.completed} done
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  No XP in this window yet. Complete a task to get on the board.
                </p>
              )}
            </section>

            {/* Members */}
            <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 mb-3">
                Members
              </h3>
              <ul className="space-y-1.5">
                {members.map((member) => (
                  <li
                    key={member.user_id}
                    className="flex items-center gap-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 px-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                        {member.display_name}
                        {member.role === 'owner' && (
                          <span className="ml-2 text-[10px] font-bold uppercase tracking-widest text-amber-500">
                            Owner
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">@{member.username}</p>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className="text-sm font-black text-slate-800 dark:text-slate-100">{member.xp} XP</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {member.current_streak} day streak
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          {/* Activity feed */}
          <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
            <div className="flex items-center justify-between gap-4 mb-3">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">Daily activity</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  A per-day rollup of XP and completed tasks from members who share their feed.
                </p>
              </div>
              {feed && (
                <button
                  onClick={() => void handleShareToggle()}
                  role="switch"
                  aria-checked={feed.share_activity_feed}
                  disabled={busy === 'share'}
                  aria-label="Share my activity in this circle"
                  className={`relative w-12 h-7 rounded-full transition-colors flex-shrink-0 disabled:opacity-60 ${
                    feed.share_activity_feed ? 'bg-primary' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`absolute top-1 w-5 h-5 rounded-full bg-white shadow transition-all ${
                      feed.share_activity_feed ? 'left-6' : 'left-1'
                    }`}
                  />
                </button>
              )}
            </div>
            {feed && feed.entries.length > 0 ? (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {feed.entries.map((entry) => (
                  <li
                    key={`${entry.day}-${entry.user_id}`}
                    className="flex items-center gap-3 py-2"
                  >
                    <span className="w-24 flex-shrink-0 text-[11px] font-bold uppercase tracking-widest text-slate-400">
                      {dayLabel(entry.day)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                        {entry.display_name}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">@{entry.username}</p>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className="text-sm font-black text-slate-800 dark:text-slate-100">+{entry.xp} XP</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {entry.completed} done
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No shared activity yet. Activity appears after members complete tasks.
              </p>
            )}
          </section>

          {/* Owner tools */}
          {detail?.can_manage && (
            <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 mb-1">Invite people</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                Use a ZenTask @username or an email address. They get an email (when it is an address),
                an inbox note and a push notification.
              </p>
              <form onSubmit={handleInvite} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={inviteHandle}
                  onChange={(event) => setInviteHandle(event.target.value)}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="@username or name@example.com"
                  className="flex-1 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
                <button
                  type="submit"
                  disabled={inviting || !inviteHandle.trim()}
                  className="px-5 py-3 bg-primary hover:bg-indigo-700 text-white font-bold rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {inviting ? 'Inviting…' : 'Invite'}
                </button>
              </form>

              {pendingInvites.length > 0 && (
                <div className="mt-4">
                  <p className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">
                    Pending invites
                  </p>
                  <ul className="space-y-1.5">
                    {pendingInvites.map((invite) => (
                      <li
                        key={invite.invite_id}
                        className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 px-3 py-2"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-700 dark:text-slate-200 truncate">
                            {invite.email ?? `User ${invite.invited_user_id?.slice(0, 8) ?? 'pending'}`}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            expires {new Date(invite.expires_at).toLocaleDateString(undefined, {
                              month: 'short',
                              day: 'numeric',
                            })}
                          </p>
                        </div>
                        <button
                          onClick={() => void handleRevoke(invite.invite_id)}
                          disabled={busy === `revoke-${invite.invite_id}`}
                          className="flex-shrink-0 px-3 py-1.5 rounded-lg text-xs font-bold text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors disabled:opacity-50"
                        >
                          Revoke
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {transferCandidates.length > 0 && (
                <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800">
                  <p className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">
                    Hand over ownership
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <select
                      value={transferTarget}
                      onChange={(event) => setTransferTarget(event.target.value)}
                      className="flex-1 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-800 dark:text-slate-100 outline-none focus:border-primary"
                    >
                      <option value="">Choose a member…</option>
                      {transferCandidates.map((member) => (
                        <option key={member.user_id} value={member.user_id}>
                          {member.display_name} (@{member.username})
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={() => void handleTransfer()}
                      disabled={!transferTarget || busy === 'transfer'}
                      className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors disabled:opacity-50"
                    >
                      Transfer
                    </button>
                  </div>
                </div>
              )}

              <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800">
                {confirmArchive ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm text-slate-600 dark:text-slate-300 mr-auto">
                      Archive this circle? Members lose access and it is purged later.
                    </p>
                    <button
                      onClick={() => setConfirmArchive(false)}
                      className="px-3 py-2 rounded-xl text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() => void handleArchive()}
                      disabled={busy === 'archive'}
                      className="px-4 py-2 rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-700 transition-colors disabled:opacity-50"
                    >
                      {busy === 'archive' ? 'Archiving…' : 'Archive circle'}
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setConfirmArchive(true)}
                    className="px-4 py-2 rounded-xl text-sm font-bold text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                  >
                    Archive circle
                  </button>
                )}
              </div>
            </section>
          )}

          {/* Leave */}
          {canLeave && (
            <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
              {leaveBlocked ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  You own this circle. Hand over ownership before you can leave, or archive it.
                </p>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    {detail?.role === 'owner'
                      ? 'Leaving archives this empty circle.'
                      : 'You can rejoin later with the join code.'}
                  </p>
                  <button
                    onClick={() => void handleLeave()}
                    disabled={busy === 'leave'}
                    className="flex-shrink-0 px-4 py-2 rounded-xl text-sm font-bold text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors disabled:opacity-50"
                  >
                    {busy === 'leave' ? 'Leaving…' : 'Leave circle'}
                  </button>
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
};

export default CirclesView;
