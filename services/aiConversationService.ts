/**
 * AI planning conversations.
 *
 * A thread belongs to the user, not a single day: it keeps its own transcript
 * and can plan tasks across any dates. Every turn runs the server-side tool
 * loop and answers with validated task operations the SPA reviews and applies
 * through the normal task endpoints.
 */

import { request, streamRequest } from './apiClient';
import type { RecurrencePattern, TaskPriority } from '../types';

export interface AIConversationSummary {
  id: string;
  startDate: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface AITaskDraft {
  title: string;
  description?: string;
  date?: string;
  project?: string;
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
  date?: string;
  project?: string | null;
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

export const listConversations = () =>
  request<{ conversations: AIConversationSummary[] }>('/ai/conversations').then(
    (body) => body.conversations
  );

export const createConversation = (date?: string, title = '') =>
  request<AIConversationSummary>('/ai/conversations', {
    method: 'POST',
    body: { ...(date ? { date } : {}), title },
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

export interface AIProgressEvent {
  type: 'stage' | 'provider' | 'tool';
  stage?: string;
  provider?: string;
  state?: 'start' | 'done' | 'failed';
  name?: string;
  label: string;
  ok?: boolean;
}

export interface SendTurnOptions {
  onEvent?: (event: AIProgressEvent) => void;
}

export const sendTurn = (
  input: {
    input: string;
    date?: string;
    timezone?: string;
    maxTasks?: number;
    conversationId?: string;
  },
  options: SendTurnOptions = {}
) =>
  streamRequest<AITurnResponse>('/ai/plan', {
    method: 'POST',
    body: {
      input: input.input,
      ...(input.date ? { date: input.date } : {}),
      ...(input.timezone ? { timezone: input.timezone } : {}),
      maxTasks: input.maxTasks ?? 40,
      ...(input.conversationId ? { conversationId: input.conversationId } : {}),
      stream: true,
    },
    onEvent: options.onEvent
      ? (event) => options.onEvent?.(event as unknown as AIProgressEvent)
      : undefined,
  });

export const recordTurnOutcome = (turnId: string, outcome: unknown) =>
  request<{ turnId: string; outcome: unknown }>(
    `/ai/turns/${encodeURIComponent(turnId)}/outcome`,
    { method: 'POST', body: outcome }
  );
