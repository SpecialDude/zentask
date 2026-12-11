import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  acceptInvite,
  createCircle,
  joinCircle,
  listCircles,
  listMyInvites,
} from '../../services/circlesService';
import type { CircleSummary, MyCircleInvite } from '../../types';

interface CirclesSectionProps {
  /** Opens the Circles tab on a specific circle. */
  onOpenCircle: (circleId: string) => void;
  /** Lets the app know the circle list changed (5th tab visibility). */
  onCirclesChanged: () => void;
  /** `/join/<code>` links land here with the code already filled in. */
  initialJoinCode?: string;
  /** `/invite/<token>` links are accepted automatically once signed in. */
  initialInviteToken?: string;
  onDeepLinkHandled?: () => void;
}

type Notice = { type: 'success' | 'error'; text: string };

const formatDate = (iso: string): string =>
  new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

const CirclesSection: React.FC<CirclesSectionProps> = ({
  onOpenCircle,
  onCirclesChanged,
  initialJoinCode,
  initialInviteToken,
  onDeepLinkHandled,
}) => {
  const [circles, setCircles] = useState<CircleSummary[]>([]);
  const [invites, setInvites] = useState<MyCircleInvite[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [creating, setCreating] = useState(false);

  const [joinCode, setJoinCode] = useState(initialJoinCode ?? '');
  const [joining, setJoining] = useState(false);

  const [acceptingToken, setAcceptingToken] = useState<string | null>(null);
  const handledInviteRef = useRef<string | null>(null);

  const refresh = useCallback(async () => {
    const [circlesResult, invitesResult] = await Promise.all([listCircles(), listMyInvites()]);
    setLoading(false);
    const firstError = circlesResult.error || invitesResult.error;
    if (firstError) {
      setLoadError(firstError.message);
      return;
    }
    setLoadError(null);
    if (circlesResult.data) setCircles(circlesResult.data);
    if (invitesResult.data) setInvites(invitesResult.data);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Deep link from /join/<code>: the input is prefilled; the link is consumed.
  useEffect(() => {
    if (!initialJoinCode) return;
    setJoinCode(initialJoinCode);
    onDeepLinkHandled?.();
  }, [initialJoinCode, onDeepLinkHandled]);

  // Deep link from /invite/<token>: accept it once for this token.
  useEffect(() => {
    if (!initialInviteToken || handledInviteRef.current === initialInviteToken) return;
    handledInviteRef.current = initialInviteToken;
    setAcceptingToken(initialInviteToken);
    acceptInvite(initialInviteToken).then(async ({ data, error }) => {
      setAcceptingToken(null);
      onDeepLinkHandled?.();
      if (error) {
        setNotice({ type: 'error', text: error.message });
        return;
      }
      if (data) {
        setNotice({
          type: 'success',
          text: data.already_member
            ? `You are already in ${data.name}.`
            : `You joined ${data.name}.`,
        });
        onCirclesChanged();
        await refresh();
        onOpenCircle(data.circle_id);
      }
    });
  }, [initialInviteToken, onDeepLinkHandled, onCirclesChanged, refresh, onOpenCircle]);

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (creating) return;
    setCreating(true);
    setNotice(null);
    const { data, error } = await createCircle(newName.trim(), newDescription.trim());
    setCreating(false);
    if (error) {
      setNotice({ type: 'error', text: error.message });
      return;
    }
    if (data) {
      setNotice({ type: 'success', text: `${data.name} is ready. Share its join code to invite people.` });
      setNewName('');
      setNewDescription('');
      onCirclesChanged();
      await refresh();
    }
  };

  const handleJoin = async (event: React.FormEvent) => {
    event.preventDefault();
    if (joining || !joinCode.trim()) return;
    setJoining(true);
    setNotice(null);
    const { data, error } = await joinCircle(joinCode.trim());
    setJoining(false);
    if (error) {
      setNotice({ type: 'error', text: error.message });
      return;
    }
    if (data) {
      setJoinCode('');
      setNotice({
        type: 'success',
        text: data.already_member ? `You are already in ${data.name}.` : `You joined ${data.name}.`,
      });
      onCirclesChanged();
      await refresh();
      onOpenCircle(data.circle_id);
    }
  };

  const handleAccept = async (invite: MyCircleInvite) => {
    setAcceptingToken(invite.token);
    setNotice(null);
    const { data, error } = await acceptInvite(invite.token);
    setAcceptingToken(null);
    if (error) {
      setNotice({ type: 'error', text: error.message });
      return;
    }
    if (data) {
      setNotice({
        type: 'success',
        text: data.already_member ? `You are already in ${data.name}.` : `You joined ${data.name}.`,
      });
      onCirclesChanged();
      await refresh();
      onOpenCircle(data.circle_id);
    }
  };

  if (loading) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 text-sm text-slate-500">
        Loading your circles…
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="space-y-3">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 text-sm text-red-600">
          {loadError}
        </div>
        <button
          onClick={() => void refresh()}
          className="px-4 py-2 rounded-xl bg-primary text-white text-sm font-bold"
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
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

      {acceptingToken && (
        <div className="p-3 rounded-xl text-sm font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
          Accepting your invite…
        </div>
      )}

      {/* Invites addressed to you */}
      {invites.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 mb-1">Invites for you</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Someone added you to a circle. Accept to see its leaderboard and activity.
          </p>
          <ul className="space-y-2">
            {invites.map((invite) => (
              <li
                key={invite.invite_id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                    {invite.circle_name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {invite.inviter} · expires {formatDate(invite.expires_at)}
                  </p>
                </div>
                <button
                  onClick={() => void handleAccept(invite)}
                  disabled={acceptingToken !== null}
                  className="flex-shrink-0 px-3 py-1.5 rounded-lg bg-primary text-white text-xs font-bold hover:bg-indigo-700 transition-colors disabled:opacity-50"
                >
                  Accept
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Your circles */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
        <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 mb-1">Your circles</h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
          Small groups for the people you plan alongside. Task titles are never shared; only XP,
          completions and daily rollups.
        </p>
        {circles.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            You are not in a circle yet. Create one below or join with a code.
          </p>
        ) : (
          <ul className="space-y-2">
            {circles.map((circle) => (
              <li
                key={circle.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                    {circle.name}
                    {circle.archived_at && (
                      <span className="ml-2 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                        Archived
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {circle.member_count} of {circle.member_cap} members
                    {circle.role === 'owner' ? ' · you own it' : ''}
                  </p>
                </div>
                <button
                  onClick={() => onOpenCircle(circle.id)}
                  className="flex-shrink-0 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                >
                  Open
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Join with a code */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
        <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 mb-1">Join a circle</h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
          Enter the 8-character join code a circle owner shared with you.
        </p>
        <form onSubmit={handleJoin} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={joinCode}
            onChange={(event) => setJoinCode(event.target.value.toUpperCase())}
            autoComplete="off"
            spellCheck={false}
            maxLength={16}
            placeholder="ABCD2345"
            className="flex-1 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-mono tracking-widest outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
          <button
            type="submit"
            disabled={joining || !joinCode.trim()}
            className="px-5 py-3 bg-primary hover:bg-indigo-700 text-white font-bold rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {joining ? 'Joining…' : 'Join'}
          </button>
        </form>
      </div>

      {/* Create a circle */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
        <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 mb-1">Create a circle</h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
          You become the owner: you can invite people, hand over ownership, or archive the circle.
        </p>
        <form onSubmit={handleCreate} className="space-y-3">
          <input
            type="text"
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            maxLength={60}
            placeholder="Circle name"
            className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
          <input
            type="text"
            value={newDescription}
            onChange={(event) => setNewDescription(event.target.value)}
            maxLength={280}
            placeholder="What is this circle for? (optional)"
            className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
          <button
            type="submit"
            disabled={creating || newName.trim().length < 2}
            className="w-full py-3 bg-primary hover:bg-indigo-700 text-white font-bold rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {creating ? 'Creating…' : 'Create circle'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default CirclesSection;
