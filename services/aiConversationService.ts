/**
 * AI planning conversations.
 *
 * A thread is scoped to one day. Every turn carries the transcript plus the
 * live tasks for that day, and answers with validated task operations the SPA
 * reviews and applies through the normal task endpoints.
 */

import { request } from './apiClient';
import type { RecurrencePattern, TaskPriority } from '../types';

export interface AIConversationSummary {
  id: string;
  targetDate: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface AITaskDraft {
  title: string;
  description?: string;
  date?: string;
  startTime?: string;
  duration?: number;
  priority?: TaskPriority;
  categoryId?: string;
  isRecurring?: boolean;
  recurrencePattern?: RecurrencePattern;
  recurrenceEndDate?: string;
  subtasks?: AITaskDraft[];
}

export interface AIChangeSet {
  title?: string;
  description?: string;
  startTime?: string | null;
  duration?: number | null;
  priority?: TaskPriority | null;
  categoryId?: string | null;
  isRecurring?: boolean;
  recurrencePattern?: RecurrencePattern | null;
  recurrenceEndDate?: string | null;
}

export type AIOperation =
  | { action: 'CREATE'; task: AITaskDraft; parentId?: string }
  | { action: 'UPDATE'; taskId: string; changes: AIChangeSet }
  | { action: 'DELETE'; taskId: string };

export interface AIMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  operations: AIOperation[];
  warnings: string[];
  outcome: unknown;
  createdAt: string;
}

export interface AITurnResponse {
  conversation: AIConversationSummary;
  turnId: string;
  message: string;
  operations: AIOperation[];
  warnings: string[];
  provider: string;
}

export interface AIApplyResult {
  applied: Array<{ action: AIOperation['action']; taskId?: string; title?: string; ids?: string[] }>;
  failed: Array<{ action: AIOperation['action']; taskId?: string; title?: string; error: string }>;
}

const conversationPath = (id: string) => `/ai/conversations/${encodeURIComponent(id)}`;

export const listConversations = (date: string) =>
  request<{ conversations: AIConversationSummary[] }>(
    `/ai/conversations?date=${encodeURIComponent(date)}`
  ).then((body) => body.conversations);

export const createConversation = (date: string, title = '') =>
  request<AIConversationSummary>('/ai/conversations', {
    method: 'POST',
    body: { date, title },
  });

export const fetchConversation = (id: string) =>
  request<{ conversation: AIConversationSummary; messages: AIMessage[] }>(
    conversationPath(id)
  );

export const renameConversation = (id: string, title: string) =>
  request<AIConversationSummary>(conversationPath(id), {
    method: 'PATCH',
    body: { title },
  });

export const deleteConversation = (id: string) =>
  request<null>(conversationPath(id), { method: 'DELETE' });

export const sendTurn = (input: {
  input: string;
  date: string;
  maxTasks?: number;
  conversationId?: string;
}) =>
  request<AITurnResponse>('/ai/plan', {
    method: 'POST',
    body: {
      input: input.input,
      date: input.date,
      maxTasks: input.maxTasks ?? 40,
      ...(input.conversationId ? { conversationId: input.conversationId } : {}),
    },
  });

export const recordTurnOutcome = (turnId: string, outcome: unknown) =>
  request<{ turnId: string; outcome: unknown }>(
    `/ai/turns/${encodeURIComponent(turnId)}/outcome`,
    { method: 'POST', body: outcome }
  );
