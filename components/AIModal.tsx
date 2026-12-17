import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Task, TaskCategory, Project } from '../types';
import { formatDateLabel, formatDateShort, formatDateTimeShort, scrollInputIntoView } from '../utils';
import VoiceRecorder from './VoiceRecorder';
import {
  AIApplyResult,
  AIConversationSummary,
  AIMessage,
  AIOperation,
  AIProgressEvent,
  AITaskDraft,
  createConversation,
  deleteConversation,
  fetchConversation,
  listConversations,
  recordTurnOutcome,
  renameConversation,
  sendTurn,
} from '../services/aiConversationService';

interface AIModalProps {
  onClose: () => void;
  onApplyOperations: (operations: AIOperation[]) => Promise<AIApplyResult>;
  categories: TaskCategory[];
  initialMode?: InputMode;
  date: string;
  timeZone?: string;
  tasks: Task[];
  projects: Project[];
}

type InputMode = 'text' | 'voice';

const MAX_COMPOSER_HEIGHT = 200;
const DRAFT_SAVE_DELAY_MS = 200;

const THREAD_STORAGE_KEY = 'zentask.ai.thread';
const DRAFT_STORAGE_KEY = 'zentask.ai.draft';

const readStoredDraft = (key: string): string => {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
};

const persistDraft = (key: string, value: string) => {
  try {
    if (value.trim()) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    // Storage can be unavailable (private mode); typing still works.
  }
};

interface PendingTurn {
  turnId: string;
  message: string;
  operations: AIOperation[];
  warnings: string[];
}

// The latest proposal decides the composer state: an assistant turn that still
// has no recorded outcome is the one awaiting apply or dismiss.
const pendingFromThread = (threadMessages: AIMessage[]): PendingTurn | null => {
  for (let index = threadMessages.length - 1; index >= 0; index -= 1) {
    const message = threadMessages[index];
    if (message.role !== 'assistant') continue;
    if (message.outcome != null || message.operations.length === 0) return null;
    return {
      turnId: message.id,
      message: message.content,
      operations: message.operations,
      warnings: message.warnings,
    };
  }
  return null;
};

const priorityClasses: Record<string, string> = {
  LOW: 'bg-slate-100 text-slate-600',
  MEDIUM: 'bg-blue-100 text-blue-600',
  HIGH: 'bg-orange-100 text-orange-600',
  URGENT: 'bg-red-100 text-red-600',
};

// Only fields the operations contract can change, in the order they matter.
const changeLabels: Record<string, string> = {
  date: 'Date',
  title: 'Title',
  description: 'Description',
  project: 'Project',
  startTime: 'Start',
  duration: 'Duration',
  priority: 'Priority',
  categoryId: 'Category',
  isRecurring: 'Recurring',
  recurrencePattern: 'Repeats',
  recurrenceEndDate: 'Repeat ends',
};

const formatValue = (field: string, value: unknown, categories: TaskCategory[]): string => {
  if (field === 'date' && typeof value === 'string' && value) return formatDateLabel(value);
  if (field === 'recurrenceEndDate' && typeof value === 'string' && value) return formatDateLabel(value);
  if (value === null || value === undefined || value === '') return '—';
  if (field === 'categoryId') return categories.find((c) => c.id === value)?.name ?? 'Unknown';
  if (field === 'duration') return `${value} min`;
  if (field === 'isRecurring') return value ? 'Yes' : 'No';
  if (field === 'priority' || field === 'recurrencePattern') return String(value).toLowerCase();
  return String(value);
};

const GLYPHS: Record<string, string> = {
  sparkles: 'M13 10V3L4 14h7v7l9-11h-7z',
  close: 'M6 18L18 6M6 6l12 12',
  edit: 'M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z',
  trash: 'M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16',
  chat: 'M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z',
  keyboard: 'M3 5h18v14H3V5zm3 3v2h2V8H6zm4 0v2h2V8h-2zm4 0v2h2V8h-2zm4 0v2h2V8h-2zM6 12v2h2v-2H6zm4 0v2h2v-2h-2zm4 0v2h2v-2h-2zm4 0v2h2v-2h-2zM6 15v2h12v-2H6z',
  mic: 'M12 18.75a6 6 0 006-6v-1.5m-6 7.5a6 6 0 01-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 01-3-3V4.5a3 3 0 116 0v8.25a3 3 0 01-3 3z',
  send: 'M12 19l9 2-9-18-9 18 9-2zm0 0v-8',
  error: 'M12 9v2m0 4h.01M5.07 19h13.86a2 2 0 001.74-2.99l-6.93-12a2 2 0 00-3.48 0l-6.93 12A2 2 0 005.07 19z',
  addTask: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4',
};

const Glyph: React.FC<{ name: string; className?: string }> = ({ name, className = 'h-5 w-5' }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    fill="none"
    viewBox="0 0 24 24"
    stroke="currentColor"
    strokeWidth={2}
  >
    <path strokeLinecap="round" strokeLinejoin="round" d={GLYPHS[name]} />
  </svg>
);

const ProgressIcon: React.FC<{ event: AIProgressEvent; active: boolean }> = ({
  event,
  active,
}) => {
  if (event.state === 'failed' || event.ok === false) {
    return <Glyph name="error" className="h-3.5 w-3.5 text-amber-500 shrink-0 mt-0.5" />;
  }
  if (active) {
    return (
      <svg
        className="animate-spin h-3.5 w-3.5 text-purple-500 shrink-0 mt-0.5"
        viewBox="0 0 24 24"
        fill="none"
      >
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
      </svg>
    );
  }
  return (
    <svg
      className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
    </svg>
  );
};

const AIModal: React.FC<AIModalProps> = ({
  onClose,
  onApplyOperations,
  categories,
  initialMode = 'text',
  date,
  timeZone,
  tasks,
  projects,
}) => {
  const [input, setInput] = useState(() => readStoredDraft(DRAFT_STORAGE_KEY));
  const [inputMode, setInputMode] = useState<InputMode>(initialMode);
  const [conversations, setConversations] = useState<AIConversationSummary[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AIMessage[]>([]);
  const [pendingTurn, setPendingTurn] = useState<PendingTurn | null>(null);
  const [lastResult, setLastResult] = useState<AIApplyResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingThread, setLoadingThread] = useState(true);
  const [isApplying, setIsApplying] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<AIProgressEvent[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const inputRef = useRef(input);
  const awaitingResponseRef = useRef(false);

  const canCompose = !loading && !isApplying && !pendingTurn && !loadingThread && inputMode === 'text';

  useEffect(() => {
    if (!canCompose || !awaitingResponseRef.current) return;
    awaitingResponseRef.current = false;
    textareaRef.current?.focus();
  }, [canCompose]);

  const storageKey = THREAD_STORAGE_KEY;
  const draftKey = DRAFT_STORAGE_KEY;

  // Grow with the text up to MAX_COMPOSER_HEIGHT, then scroll inside the box.
  const resizeComposer = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const borders = el.offsetHeight - el.clientHeight;
    el.style.height = `${Math.min(el.scrollHeight + borders, MAX_COMPOSER_HEIGHT)}px`;
  }, []);

  useLayoutEffect(() => {
    inputRef.current = input;
    resizeComposer();
  }, [input, resizeComposer]);

  // Keep the unsent draft across closes and reloads: debounced writes, flushed
  // on pagehide/unmount so the last keystroke still lands.
  useEffect(() => {
    const timer = window.setTimeout(
      () => persistDraft(draftKey, inputRef.current),
      DRAFT_SAVE_DELAY_MS
    );
    return () => window.clearTimeout(timer);
  }, [draftKey, input]);

  useEffect(() => {
    const flush = () => persistDraft(draftKey, inputRef.current);
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [draftKey]);

  const currentConversation = useMemo(
    () => conversations.find((c) => c.id === conversationId) ?? null,
    [conversations, conversationId]
  );

  const remember = (id: string | null) => {
    if (id) localStorage.setItem(storageKey, id);
    else localStorage.removeItem(storageKey);
  };

  const refreshList = useCallback(async () => {
    try {
      setConversations(await listConversations());
    } catch {
      // A stale list is harmless; the thread pane still works.
    }
  }, []);

  const openThread = useCallback(
    async (id: string) => {
      setLoadingThread(true);
      try {
        setConversationId(id);
        remember(id);
        const thread = await fetchConversation(id);
        setMessages(thread.messages);
        setPendingTurn(pendingFromThread(thread.messages));
      } catch (err: any) {
        setError(err?.message || 'Failed to load this conversation.');
      } finally {
        setLoadingThread(false);
      }
    },
    // remember closes over storageKey/date
    [storageKey]
  );

  useEffect(() => {
    let cancelled = false;
    setLoadingThread(true);
    (async () => {
      try {
        const list = await listConversations();
        if (cancelled) return;
        setConversations(list);
        const stored = localStorage.getItem(storageKey);
        const pick = list.find((c) => c.id === stored) ?? list[0] ?? null;
        if (!pick) {
          setConversationId(null);
          setMessages([]);
          setPendingTurn(null);
          localStorage.removeItem(storageKey);
          return;
        }
        // Bind the thread before its messages arrive so a quick first message
        // resumes it instead of starting a parallel conversation.
        setConversationId(pick.id);
        localStorage.setItem(storageKey, pick.id);
        const thread = await fetchConversation(pick.id);
        if (cancelled) return;
        setMessages(thread.messages);
        setPendingTurn(pendingFromThread(thread.messages));
      } catch (err: any) {
        if (!cancelled) setError(err?.message || 'Failed to load your conversations.');
      } finally {
        if (!cancelled) setLoadingThread(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [storageKey]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, pendingTurn, loading, progress]);

  const handleVoiceTranscript = useCallback((transcript: string) => {
    setInput(transcript);
  }, []);

  const handleSend = async () => {
    const text = input.trim();
    if (!text || loading || loadingThread || pendingTurn || isApplying) return;
    awaitingResponseRef.current = true;
    setLoading(true);
    setError(null);
    setLastResult(null);
    setProgress([]);
    try {
      let id = conversationId;
      if (!id) {
        const created = await createConversation(date);
        id = created.id;
        setConversationId(id);
        setConversations((prev) => [created, ...prev]);
        remember(id);
      }
      const turn = await sendTurn(
        { input: text, date, timezone: timeZone, conversationId: id },
        {
          onEvent: (event) => setProgress((prev) => [...prev.slice(-39), event]),
        }
      );

      const userMessage: AIMessage = {
        id: `local-${turn.turnId}`,
        role: 'user',
        content: text,
        operations: [],
        warnings: [],
        outcome: null,
        createdAt: new Date().toISOString(),
      };
      const assistantMessage: AIMessage = {
        id: turn.turnId,
        role: 'assistant',
        content: turn.message,
        operations: turn.operations,
        warnings: turn.warnings,
        outcome: null,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, userMessage, assistantMessage]);
      setInput('');

      if (turn.operations.length === 0) {
        recordTurnOutcome(turn.turnId, { applied: 0, failed: 0, dismissed: false }).catch(() => undefined);
      } else {
        setPendingTurn({
          turnId: turn.turnId,
          message: turn.message,
          operations: turn.operations,
          warnings: turn.warnings,
        });
      }
      refreshList();
    } catch (err: any) {
      setError(err?.message || 'Failed to reach the AI. Check your connection and try again.');
    } finally {
      setLoading(false);
      setProgress([]);
    }
  };

  const handleApply = async () => {
    if (!pendingTurn || isApplying) return;
    setIsApplying(true);
    setError(null);
    try {
      const result = await onApplyOperations(pendingTurn.operations);
      const outcome = {
        applied: result.applied.length,
        failed: result.failed.length,
        failures: result.failed,
      };
      setLastResult(result);
      recordTurnOutcome(pendingTurn.turnId, outcome).catch(() => undefined);
      setMessages((prev) =>
        prev.map((message) =>
          message.id === pendingTurn.turnId ? { ...message, outcome } : message
        )
      );
      setPendingTurn(null);
    } catch (err: any) {
      setError(err?.message || 'Failed to apply the proposed changes.');
    } finally {
      setIsApplying(false);
    }
  };

  const handleDismiss = () => {
    if (!pendingTurn) return;
    const outcome = { applied: 0, failed: 0, dismissed: true };
    recordTurnOutcome(pendingTurn.turnId, outcome).catch(() => undefined);
    setMessages((prev) =>
      prev.map((message) => (message.id === pendingTurn.turnId ? { ...message, outcome } : message))
    );
    setPendingTurn(null);
    setLastResult(null);
  };

  const handleNew = async () => {
    if (loading || isApplying) return;
    setError(null);
    try {
      const created = await createConversation(date);
      setConversations((prev) => [created, ...prev]);
      setConversationId(created.id);
      setMessages([]);
      setPendingTurn(null);
      setLastResult(null);
      setInput('');
      remember(created.id);
    } catch (err: any) {
      setError(err?.message || 'Failed to start a new conversation.');
    }
  };

  const handleSelect = (id: string) => {
    if (!id || id === conversationId) return;
    setPendingTurn(null);
    setLastResult(null);
    setError(null);
    openThread(id);
  };

  const startRename = () => {
    if (!currentConversation) return;
    setRenaming(true);
    setTitleDraft(currentConversation.title);
  };

  const saveRename = async () => {
    const title = titleDraft.trim();
    if (!currentConversation) return;
    if (!title) {
      setRenaming(false);
      return;
    }
    try {
      const updated = await renameConversation(currentConversation.id, title);
      setConversations((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    } catch (err: any) {
      setError(err?.message || 'Failed to rename this conversation.');
    } finally {
      setRenaming(false);
    }
  };

  const handleDelete = async () => {
    if (!conversationId || loading || isApplying) return;
    try {
      await deleteConversation(conversationId);
      const remaining = conversations.filter((c) => c.id !== conversationId);
      setConversations(remaining);
      setPendingTurn(null);
      setLastResult(null);
      setMessages([]);
      setInput('');
      if (remaining.length > 0) {
        await openThread(remaining[0].id);
      } else {
        setConversationId(null);
        remember(null);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to delete this conversation.');
    }
  };

  const taskTitle = (id: string) => tasks.find((t) => t.id === id)?.title ?? `Task ${id.slice(0, 8)}`;
  const projectName = (id: string | null | undefined) =>
    id ? projects.find((p) => p.id === id)?.name : undefined;

  const renderCreate = (draft: AITaskDraft, depth = 0) => (
    <div
      key={`create-${draft.title}-${depth}`}
      className={`p-3 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-100 dark:border-emerald-900/40 ${
        depth > 0 ? 'ml-4 mt-2' : ''
      }`}
    >
      <div className="flex items-center gap-2 flex-wrap">
        <Glyph name="addTask" className="h-4 w-4 text-emerald-600" />
        <span className="font-semibold text-sm text-slate-800 dark:text-slate-100">{draft.title}</span>
        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300">
          {formatDateLabel(draft.date || date)}
        </span>
        {draft.project && (
          <span className="text-[10px] px-2 py-0.5 rounded-full border border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-300">
            Project: {draft.project}
          </span>
        )}
        {draft.priority && (
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${priorityClasses[draft.priority] || 'bg-slate-100 text-slate-600'}`}>
            {draft.priority}
          </span>
        )}
        {draft.startTime && <span className="text-[10px] text-slate-500">at {draft.startTime}</span>}
        {draft.duration ? <span className="text-[10px] text-slate-500">{draft.duration} min</span> : null}
        {draft.isRecurring && (
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-600 uppercase">
            {draft.recurrencePattern || 'recurring'}
          </span>
        )}
        {draft.categoryId && (
          <span className="text-[10px] px-2 py-0.5 rounded-full border border-slate-200 dark:border-slate-700 text-slate-500">
            {categories.find((c) => c.id === draft.categoryId)?.name ?? 'Unknown'}
          </span>
        )}
      </div>
      {draft.description && (
        <p className="text-xs text-slate-500 mt-1 line-clamp-2">{draft.description}</p>
      )}
      {(draft.subtasks ?? []).map((sub) => renderCreate(sub, depth + 1))}
    </div>
  );

  const renderUpdate = (taskId: string, changes: Record<string, unknown>) => {
    const task = tasks.find((t) => t.id === taskId);
    return (
      <div
        key={`update-${taskId}`}
        className="p-3 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-100 dark:border-amber-900/40"
      >
        <div className="flex items-center gap-2 flex-wrap">
          <Glyph name="edit" className="h-4 w-4 text-amber-600" />
          <span className="font-semibold text-sm text-slate-800 dark:text-slate-100">{taskTitle(taskId)}</span>
          {task && (
            <span className="text-[10px] text-slate-500">{formatDateLabel(task.date)}</span>
          )}
          {task?.projectId && projectName(task.projectId) && (
            <span className="text-[10px] px-2 py-0.5 rounded-full border border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-300">
              Project: {projectName(task.projectId)}
            </span>
          )}
        </div>
        <div className="mt-2 space-y-1">
          {Object.entries(changes)
            .sort(([a], [b]) => Object.keys(changeLabels).indexOf(a) - Object.keys(changeLabels).indexOf(b))
            .map(([field, next]) => {
            const previous = task
              ? field === 'project'
                ? projectName(task.projectId)
                : (task as unknown as Record<string, unknown>)[field]
              : undefined;
            return (
              <div key={field} className="text-xs text-slate-600 dark:text-slate-300 flex flex-wrap gap-1">
                <span className="font-medium">{changeLabels[field] ?? field}:</span>
                <span className="line-through text-slate-400">{formatValue(field, previous, categories)}</span>
                <span>→</span>
                <span className="font-medium text-slate-800 dark:text-slate-100">{formatValue(field, next, categories)}</span>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderDelete = (taskId: string) => (
    <div
      key={`delete-${taskId}`}
      className="p-3 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-100 dark:border-red-900/40"
    >
      <div className="flex items-center gap-2 flex-wrap">
        <Glyph name="trash" className="h-4 w-4 text-red-500" />
        <span className="font-semibold text-sm text-slate-800 dark:text-slate-100 line-through decoration-red-400">
          {taskTitle(taskId)}
        </span>
      </div>
    </div>
  );

  const renderOperation = (operation: AIOperation, index: number) => {
    if (operation.action === 'CREATE') return renderCreate(operation.task);
    if (operation.action === 'UPDATE') {
      return renderUpdate(operation.taskId, operation.changes as unknown as Record<string, unknown>);
    }
    return renderDelete(operation.taskId);
  };

  const renderOutcome = (outcome: unknown) => {
    if (!outcome || typeof outcome !== 'object') return null;
    const data = outcome as Record<string, unknown>;
    if (data.dismissed) return <span className="text-[10px] text-slate-400">Dismissed</span>;
    if (typeof data.applied !== 'number') return null;
    const failed = typeof data.failed === 'number' ? data.failed : 0;
    return (
      <span className={`text-[10px] ${failed ? 'text-red-500' : 'text-emerald-600'}`}>
        {data.applied} applied{failed ? ` · ${failed} failed` : ''}
      </span>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={onClose}></div>
      <div className="relative bg-white dark:bg-slate-900 w-full max-w-2xl rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in duration-200 max-h-[90dvh] flex flex-col">
        {/* Header */}
        <div className="p-4 md:p-5 border-b border-slate-100 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center space-x-3 min-w-0">
              <div className="w-10 h-10 bg-purple-100 dark:bg-purple-900/30 rounded-xl flex items-center justify-center text-purple-600 shrink-0">
                <Glyph name="sparkles" className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-lg font-bold truncate">AI Assistant</h2>
                <p className="text-xs text-slate-500 truncate">
                  Multi-day planning · new tasks default to {formatDateShort(date)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Close"
            >
              <Glyph name="close" className="h-5 w-5" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            {renaming ? (
              <div className="flex-1 flex items-center gap-2">
                <input
                  autoFocus
                  value={titleDraft}
                  maxLength={120}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') saveRename();
                    if (e.key === 'Escape') setRenaming(false);
                  }}
                  className="flex-1 bg-slate-50 dark:bg-slate-800 border-2 border-purple-500 rounded-xl px-3 py-1.5 text-sm outline-none"
                  placeholder="Conversation name"
                />
                <button
                  type="button"
                  onClick={saveRename}
                  className="px-3 py-1.5 text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 rounded-lg"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setRenaming(false)}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <>
                <select
                  value={conversationId ?? ''}
                  onChange={(e) => handleSelect(e.target.value)}
                  disabled={loadingThread || conversations.length === 0}
                  className="flex-1 min-w-0 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm outline-none disabled:opacity-60"
                >
                  {conversations.length === 0 && <option value="">No conversations yet</option>}
                  {conversations.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title || 'Untitled plan'} · {formatDateTimeShort(c.updatedAt, timeZone)}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={startRename}
                  disabled={!currentConversation}
                  className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
                  aria-label="Rename conversation"
                >
                  <Glyph name="edit" className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={!conversationId}
                  className="p-2 rounded-xl text-slate-500 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-900/20 disabled:opacity-40"
                  aria-label="Delete conversation"
                >
                  <Glyph name="trash" className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleNew}
                  disabled={loading}
                  className="px-3 py-2 text-xs font-bold text-purple-600 bg-purple-50 dark:bg-purple-900/20 hover:bg-purple-100 dark:hover:bg-purple-900/40 rounded-xl whitespace-nowrap"
                >
                  + New
                </button>
              </>
            )}
          </div>
        </div>

        {/* Transcript */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 md:p-5 space-y-3 custom-scrollbar">
          {loadingThread ? (
            <div className="flex items-center justify-center py-10 text-slate-400 text-sm gap-2">
              <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              Loading conversation…
            </div>
          ) : messages.length === 0 && !pendingTurn ? (
            <div className="text-center py-8 space-y-2">
              <div className="w-12 h-12 mx-auto bg-purple-100 dark:bg-purple-900/30 rounded-2xl flex items-center justify-center text-purple-600">
                <Glyph name="chat" className="h-6 w-6" />
              </div>
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Plan any date</p>
              <p className="text-xs text-slate-500 max-w-xs mx-auto">
                Ask for work on any day, week or month ahead. The assistant looks up tasks across your account, then proposes new tasks, reschedules, edits or clears them. Keep talking in the same thread to refine the plan.
              </p>
            </div>
          ) : (
            messages.map((message) => (
              <div
                key={message.id}
                className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 ${
                    message.role === 'user'
                      ? 'bg-purple-600 text-white rounded-br-md'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-bl-md border border-slate-100 dark:border-slate-700'
                  }`}
                >
                  <p className="text-sm whitespace-pre-wrap break-words">{message.content}</p>
                  {message.role === 'assistant' && message.operations.length > 0 && (
                    <p className="text-[10px] mt-1 text-slate-400">
                      Proposed {message.operations.length} change{message.operations.length === 1 ? '' : 's'}
                      {message.outcome ? <> · {renderOutcome(message.outcome)}</> : null}
                    </p>
                  )}
                  {message.role === 'assistant' && message.warnings.length > 0 && (
                    <div className="mt-1.5 text-[10px] text-amber-600 dark:text-amber-400 space-y-0.5">
                      {message.warnings.map((warning) => (
                        <p key={warning}>• {warning}</p>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}

          {loading && (
            <div className="flex justify-start">
              <div className="max-w-[85%] min-w-[240px] bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 rounded-2xl rounded-bl-md px-3.5 py-2.5 space-y-1.5">
                {progress.length === 0 ? (
                  <div className="flex items-center gap-2 text-slate-400 text-sm">
                    <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Thinking…
                  </div>
                ) : (
                  progress.map((event, index) => {
                    const active = index === progress.length - 1 && event.state !== 'failed';
                    const failed = event.state === 'failed' || event.ok === false;
                    return (
                      <div
                        key={`${event.type}-${event.stage ?? event.name ?? event.provider ?? index}-${index}`}
                        className="flex items-start gap-2 text-xs leading-5"
                      >
                        <ProgressIcon event={event} active={active} />
                        <span
                          className={
                            failed
                              ? 'text-amber-600 dark:text-amber-400'
                              : active
                                ? 'text-slate-700 dark:text-slate-200'
                                : 'text-slate-500 dark:text-slate-400'
                          }
                        >
                          {event.label}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {pendingTurn && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-3 space-y-2 bg-white dark:bg-slate-900">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wide">
                  Proposed changes
                </p>
                <span className="text-[10px] text-slate-400">{pendingTurn.operations.length} pending</span>
              </div>
              <div className="space-y-2 max-h-56 overflow-y-auto custom-scrollbar pr-1">
                {pendingTurn.operations.map((operation, index) => renderOperation(operation, index))}
              </div>
              {pendingTurn.warnings.length > 0 && (
                <div className="p-2 bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-400 text-[10px] rounded-lg space-y-0.5">
                  {pendingTurn.warnings.map((warning) => (
                    <p key={warning}>• {warning}</p>
                  ))}
                </div>
              )}
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleDismiss}
                  disabled={isApplying}
                  className="flex-1 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all disabled:opacity-40"
                >
                  Dismiss
                </button>
                <button
                  type="button"
                  onClick={handleApply}
                  disabled={isApplying || pendingTurn.operations.length === 0}
                  className="flex-1 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-md shadow-emerald-500/20 transition-all disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-1.5"
                >
                  {isApplying ? (
                    <>
                      <svg className="animate-spin h-3.5 w-3.5" viewBox="0 0 24 24" fill="none">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                      </svg>
                      Applying…
                    </>
                  ) : (
                    <>Apply {pendingTurn.operations.length} change{pendingTurn.operations.length === 1 ? '' : 's'}</>
                  )}
                </button>
              </div>
            </div>
          )}

          {lastResult && (
            <div
              className={`p-2.5 rounded-xl text-[11px] ${
                lastResult.failed.length
                  ? 'bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400'
                  : 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400'
              }`}
            >
              <p className="font-semibold">
                {lastResult.applied.length} change{lastResult.applied.length === 1 ? '' : 's'} applied
                {lastResult.failed.length ? `, ${lastResult.failed.length} failed` : ''}.
              </p>
              {lastResult.failed.map((failure, index) => (
                <p key={`${failure.action}-${failure.taskId ?? failure.title}-${index}`}>
                  • {failure.action} {failure.title ?? (failure.taskId ? `"${taskTitle(failure.taskId)}"` : '')}: {failure.error}
                </p>
              ))}
            </div>
          )}

          {error && (
            <div className="p-2.5 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 text-xs rounded-xl flex items-center gap-2">
              <Glyph name="error" className="h-4 w-4" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Composer */}
        <div className="p-4 md:p-5 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 rounded-xl p-1">
            <button
              type="button"
              onClick={() => setInputMode('text')}
              className={`flex-1 flex items-center justify-center gap-2 py-1.5 px-4 rounded-lg text-xs font-medium transition-all ${
                inputMode === 'text'
                  ? 'bg-white dark:bg-slate-700 text-purple-600 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
              }`}
            >
              <Glyph name="keyboard" className="h-4 w-4" />
              Type
            </button>
            <button
              type="button"
              onClick={() => setInputMode('voice')}
              className={`flex-1 flex items-center justify-center gap-2 py-1.5 px-4 rounded-lg text-xs font-medium transition-all ${
                inputMode === 'voice'
                  ? 'bg-white dark:bg-slate-700 text-purple-600 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
              }`}
            >
              <Glyph name="mic" className="h-4 w-4" />
              Voice
            </button>
          </div>

          {inputMode === 'voice' && (
            <VoiceRecorder onTranscriptChange={handleVoiceTranscript} disabled={loading} />
          )}

          <div className="flex items-end gap-2">
            <textarea
              ref={textareaRef}
              className="flex-1 bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-purple-500 focus:ring-0 rounded-2xl px-4 py-3 text-sm transition-colors outline-none resize-none min-h-[52px] overflow-y-auto disabled:opacity-60"
              placeholder={
                loadingThread
                  ? 'Loading this conversation…'
                  : pendingTurn
                    ? 'Apply or dismiss the proposal above to continue…'
                    : inputMode === 'voice'
                      ? 'Your voice transcript will appear here…'
                      : 'e.g. Plan my app launch over the next 6 weeks, move the gym to 7am tomorrow, or clear Friday'
              }
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onFocus={scrollInputIntoView}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              disabled={loading || loadingThread || !!pendingTurn}
            />
            <button
              type="button"
              onClick={handleSend}
              disabled={loading || loadingThread || !input.trim() || !!pendingTurn}
              className={`h-[52px] px-5 rounded-2xl font-bold text-white transition-all shadow-lg flex items-center gap-1.5 ${
                loading || loadingThread || !input.trim() || pendingTurn
                  ? 'bg-purple-300 dark:bg-purple-900 cursor-not-allowed shadow-none'
                  : 'bg-purple-600 hover:bg-purple-700 shadow-purple-500/20 active:scale-95'
              }`}
            >
              {loading ? (
                <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
              ) : (
                <Glyph name="send" className="h-5 w-5" />
              )}
            </button>
          </div>
          <p className="text-[10px] text-slate-400 text-center">
            Enter sends · Shift+Enter for a new line · history is kept for 90 days
          </p>
        </div>
      </div>
    </div>
  );
};

export default AIModal;
