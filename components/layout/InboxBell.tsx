import React, { useCallback, useEffect, useRef, useState } from 'react';
import { getInbox, markInboxRead, markInboxReadAll } from '../../services/inboxService';
import type { InboxPage } from '../../types';

interface InboxBellProps {
  /** Circle invites land in Settings → Circles; other kinds just mark read. */
  onOpenCircles: () => void;
}

const relativeTime = (iso: string): string => {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? 'yesterday' : `${days}d ago`;
};

/**
 * Header bell for the in-app inbox. Unread count refreshes on mount, when the
 * panel opens, and when the window regains focus (push may have landed while
 * the app was in the background).
 */
const InboxBell: React.FC<InboxBellProps> = ({ onOpenCircles }) => {
  const [open, setOpen] = useState(false);
  const [inbox, setInbox] = useState<InboxPage | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error: loadError } = await getInbox();
    setLoading(false);
    if (loadError) {
      setError(loadError.message);
      return;
    }
    setError(null);
    if (data) setInbox(data);
  }, []);

  useEffect(() => {
    void load();
    const onFocus = () => void load();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [load]);

  useEffect(() => {
    if (!open) return;
    void load();
    const onClick = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, load]);

  const unread = inbox?.unread_count ?? 0;

  const openItem = async (index: number) => {
    if (!inbox) return;
    const item = inbox.items[index];
    if (!item) return;
    if (item.read_at === null) {
      const { data } = await markInboxRead(item.id);
      if (data) {
        setInbox((current) => {
          if (!current) return current;
          const items = current.items.map((row, rowIndex) =>
            rowIndex === index ? { ...row, read_at: data.read_at } : row
          );
          return { items, unread_count: Math.max(0, current.unread_count - 1) };
        });
      }
    }
    if (item.kind === 'circle_invite') {
      setOpen(false);
      onOpenCircles();
    } else if (item.kind === 'broadcast') {
      const url = typeof item.data?.url === 'string' ? item.data.url : '/';
      setOpen(false);
      if (url.startsWith('/')) {
        window.location.assign(url);
      } else {
        window.open(url, '_blank', 'noopener');
      }
    }
  };

  const markAll = async () => {
    const { data } = await markInboxReadAll();
    if (!data) return;
    setInbox((current) => {
      if (!current) return current;
      const now = new Date().toISOString();
      return {
        items: current.items.map((row) => (row.read_at ? row : { ...row, read_at: now })),
        unread_count: 0,
      };
    });
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={unread > 0 ? `Inbox, ${unread} unread` : 'Inbox'}
        aria-expanded={open}
        className="relative p-2 text-slate-400 hover:text-primary hover:bg-primary/10 rounded-xl transition-all"
      >
        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 md:h-6 md:w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.4-1.4A2 2 0 0118 14.2V11a6 6 0 10-12 0v3.2a2 2 0 01-.6 1.4L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
        </svg>
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl z-50 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800">
            <p className="text-sm font-bold text-slate-700 dark:text-slate-200">Inbox</p>
            {unread > 0 && (
              <button
                type="button"
                onClick={markAll}
                className="text-xs font-semibold text-primary hover:underline"
              >
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto custom-scrollbar">
            {loading && !inbox && (
              <p className="px-4 py-6 text-sm text-slate-500">Loading…</p>
            )}
            {error && <p className="px-4 py-4 text-sm text-red-600">{error}</p>}
            {inbox && inbox.items.length === 0 && (
              <p className="px-4 py-6 text-sm text-slate-500">
                Nothing here yet. Circle invites and product updates will show up here.
              </p>
            )}
            {inbox?.items.map((item, index) => (
              <button
                key={item.id}
                type="button"
                onClick={() => void openItem(index)}
                className={`w-full text-left px-4 py-3 border-b border-slate-50 dark:border-slate-800/60 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors ${
                  item.read_at === null ? 'bg-primary/5' : ''
                }`}
              >
                <div className="flex items-start gap-2">
                  {item.read_at === null && (
                    <span className="mt-1.5 h-2 w-2 rounded-full bg-primary flex-shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-200 truncate">
                      {item.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                      {item.body}
                    </p>
                    <p className="text-[10px] font-medium text-slate-400 mt-1">
                      {relativeTime(item.created_at)}
                    </p>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default InboxBell;
