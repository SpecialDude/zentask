
import React from 'react';
import { getSession } from './services/authClient';

export const generateId = () => Math.random().toString(36).substr(2, 9);

export const getBrowserTimeZone = (): string => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
};

// The timezone chosen in Settings → Account, falling back to the device zone.
export const getUserTimeZone = (): string => {
  const stored = getSession()?.user.user_metadata?.timezone;
  return typeof stored === 'string' && stored ? stored : getBrowserTimeZone();
};

export const getDateStrInTimeZone = (date: Date, timeZone?: string): string => {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timeZone || getUserTimeZone(),
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const year = parts.find((part) => part.type === 'year')?.value;
    const month = parts.find((part) => part.type === 'month')?.value;
    const day = parts.find((part) => part.type === 'day')?.value;
    if (year && month && day) return `${year}-${month}-${day}`;
  } catch {
    // Fall through to the device-local date for an unknown zone.
  }
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const getTodayStr = (timeZone?: string) =>
  getDateStrInTimeZone(new Date(), timeZone || getUserTimeZone());

// Floating calendar dates (YYYY-MM-DD) are parsed at local midnight so a date
// never shifts to the previous day when rendered.
export const parseDateOnly = (value: string): Date => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return new Date(value);
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
};

export const toDateStr = (date: Date): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const addDaysToDateStr = (dateStr: string, offset: number): string => {
  const date = parseDateOnly(dateStr);
  date.setDate(date.getDate() + offset);
  return toDateStr(date);
};

export const formatDateShort = (value?: string | null): string => {
  if (!value) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return value;
  return parseDateOnly(value).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
};

export const formatDateLabel = (value?: string | null): string => {
  if (!value) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return value;
  return parseDateOnly(value).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

// Instants (UTC timestamps) rendered in the account's timezone.
export const formatDateTime = (value: number | string, timeZone?: string): string => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: timeZone || getUserTimeZone(),
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
};

export const formatDateTimeShort = (value: number | string, timeZone?: string): string => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: timeZone || getUserTimeZone(),
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
};

export const formatDuration = (minutes: number) => {
  if (!minutes) return '';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
};

export const getSubtasks = (tasks: any[], parentId: string, date?: string) => {
  return tasks.filter(t => t.parentId === parentId && (!date || t.date === date));
};

export const calculateAggregateProgress = (taskId: string, allTasks: any[]): number => {
  const task = allTasks.find(t => t.id === taskId);
  if (!task) return 0;

  const subtasks = allTasks.filter(t => t.parentId === taskId && t.date === task.date);
  if (subtasks.length === 0) return task.completion || 0;

  const totalProgress = subtasks.reduce((acc, sub) => acc + calculateAggregateProgress(sub.id, allTasks), 0);
  return Math.round(totalProgress / subtasks.length);
};

import { TaskStatus } from './types';

export const getStatusFromProgress = (progress: number): TaskStatus => {
  if (progress >= 100) return TaskStatus.COMPLETED;
  if (progress > 0) return TaskStatus.IN_PROGRESS;
  return TaskStatus.TODO;
};

// Mobile keyboard scroll helper - scrolls focused input into view
export const scrollInputIntoView = (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
  setTimeout(() => {
    e.target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, 300); // Delay to allow keyboard to appear
};
