/**
 * Task Service
 * Talks to the Django API. Call sites keep the Supabase-era `{ data, error }`
 * envelope so the hooks did not need to change shape.
 */

import { request, requestAll, toServiceError as toError } from './apiClient';
import type { ServiceError } from './apiClient';
import { Task, TaskStatus, RecurrencePattern } from '../types';
import { generateId, parseDateOnly, toDateStr } from '../utils';

const taskPath = (id: string) => `/tasks/${encodeURIComponent(id)}`;

// The UI models "no value" as ''. DRF's TimeField/DateField/ChoiceField reject
// '', so empty optional values go over the wire as null.
const OPTIONAL_NON_TEXT = [
    'startTime',
    'duration',
    'recurrenceEndDate',
    'carriedOverTo',
    'carriedOverFrom',
    'priority',
    'projectId',
] as const;

const forWire = <T extends Partial<Task>>(payload: T): T => {
    const out: Record<string, unknown> = { ...payload };
    for (const key of OPTIONAL_NON_TEXT) {
        if (out[key] === '') out[key] = null;
    }
    return out as T;
};

// ==================== Fetch Operations ====================

// The API scopes rows to the session, so `userId` is accepted but unused.
export const fetchTasks = async (_userId: string): Promise<{ data: Task[] | null; error: ServiceError | null }> => {
    try {
        return { data: await requestAll<Task>('/tasks'), error: null };
    } catch (error) {
        return { data: null, error: toError(error) };
    }
};

// ==================== Create Operations ====================

export const insertTasks = async (tasks: Task[]): Promise<{ error: ServiceError | null }> => {
    try {
        await request('/tasks/bulk', { method: 'POST', body: tasks.map(forWire) });
        return { error: null };
    } catch (error) {
        return { error: toError(error) };
    }
};

export const createTask = (
    taskData: Omit<Task, 'id' | 'createdAt' | 'updatedAt' | 'user_id'>,
    userId: string
): Task => {
    return {
        ...taskData,
        id: generateId(),
        user_id: userId,
        createdAt: Date.now(),
        updatedAt: Date.now(),
    } as Task;
};

// ==================== Update Operations ====================

export interface TaskUpdateResult {
    finalUpdates: Partial<Task>;
    error: any | null;
}

/**
 * Normalizes status and completion to ensure consistency
 */
export const normalizeStatusAndCompletion = (
    originalTask: Task,
    updates: Partial<Task>
): Partial<Task> => {
    const finalUpdates = { ...updates };

    if (updates.status) {
        if (updates.status === TaskStatus.COMPLETED) finalUpdates.completion = 100;
        else if (updates.status === TaskStatus.TODO) finalUpdates.completion = 0;
        else if (updates.status === TaskStatus.IN_PROGRESS &&
            (originalTask.completion === 0 || originalTask.completion === 100)) {
            finalUpdates.completion = 50;
        }
    } else if (updates.completion !== undefined) {
        if (updates.completion >= 100) finalUpdates.status = TaskStatus.COMPLETED;
        else if (updates.completion === 0) finalUpdates.status = TaskStatus.TODO;
        else finalUpdates.status = TaskStatus.IN_PROGRESS;
    }

    return finalUpdates;
};

export const updateTaskInDb = async (
    id: string,
    updates: Partial<Task>
): Promise<{ error: ServiceError | null }> => {
    try {
        await request(taskPath(id), {
            method: 'PATCH',
            body: forWire({ ...updates, updatedAt: Date.now() }),
        });
        return { error: null };
    } catch (error) {
        return { error: toError(error) };
    }
};

export const updateMultipleTasksInDb = async (
    ids: string[],
    updates: Partial<Task>
): Promise<{ error: ServiceError | null }> => {
    if (ids.length === 0) return { error: null };
    try {
        await request('/tasks/bulk', {
            method: 'PATCH',
            body: { ids, ...forWire(updates), updatedAt: Date.now() },
        });
        return { error: null };
    } catch (error) {
        return { error: toError(error) };
    }
};

// ==================== Delete Operations ====================

export const deleteTaskFromDb = async (id: string): Promise<{ error: ServiceError | null }> => {
    try {
        await request(taskPath(id), { method: 'DELETE' });
        return { error: null };
    } catch (error) {
        return { error: toError(error) };
    }
};

/**
 * Delete several tasks one at a time. The parent FK cascades, so a row an
 * earlier delete already removed answers 404; that is not a failure.
 */
export const deleteTasksFromDb = async (ids: string[]): Promise<{ error: ServiceError | null }> => {
    let firstError: ServiceError | null = null;
    for (const id of ids) {
        const { error } = await deleteTaskFromDb(id);
        if (error && error.status !== 404 && !firstError) firstError = error;
    }
    return { error: firstError };
};

// ==================== Carry-over Operations ====================

/** Server-side clone of the task, its subtasks and (when needed) its parent. */
export const carryOverTaskInDb = async (
    id: string,
    date: string,
    reason?: string
): Promise<{ error: ServiceError | null }> => {
    try {
        await request(`${taskPath(id)}/carry-over`, {
            method: 'POST',
            body: { date, reason: reason || undefined },
        });
        return { error: null };
    } catch (error) {
        return { error: toError(error) };
    }
};

// ==================== Helper Functions ====================

/**
 * Syncs parent task completion based on children's status
 * Pure function - returns updated tasks array
 */
export const syncParentCompletion = (taskId: string, allTasks: Task[]): Task[] => {
    const task = allTasks.find(t => t.id === taskId);
    if (!task?.parentId) return allTasks;

    const parent = allTasks.find(t => t.id === task.parentId);
    if (!parent) return allTasks;

    // Get all siblings (same parent and same date)
    const siblings = allTasks.filter(
        t => t.parentId === parent.id && t.date === parent.date
    );

    if (siblings.length === 0) return allTasks;

    // Calculate aggregate completion
    const avgCompletion = Math.round(
        siblings.reduce((sum, s) => sum + (s.completion || 0), 0) / siblings.length
    );

    // Determine parent status
    let parentStatus: TaskStatus;
    if (avgCompletion >= 100) parentStatus = TaskStatus.COMPLETED;
    else if (avgCompletion === 0) parentStatus = TaskStatus.TODO;
    else parentStatus = TaskStatus.IN_PROGRESS;

    // Update parent in array
    let updated = allTasks.map(t =>
        t.id === parent.id
            ? { ...t, completion: avgCompletion, status: parentStatus, updatedAt: Date.now() }
            : t
    );

    // Recursively sync grandparent
    if (parent.parentId) {
        updated = syncParentCompletion(parent.id, updated);
    }

    return updated;
};

/**
 * Collects all task IDs in a hierarchy (up and down)
 */
export const collectTaskHierarchy = (
    taskId: string,
    taskDate: string,
    allTasks: Task[]
): Set<string> => {
    const treeIds = new Set<string>();

    // Go Down - collect children
    const collectDown = (parentId: string) => {
        treeIds.add(parentId);
        allTasks
            .filter(t => t.parentId === parentId && t.date === taskDate)
            .forEach(c => collectDown(c.id));
    };
    collectDown(taskId);

    // Go Up - collect parents
    let current = allTasks.find(t => t.id === taskId);
    while (current?.parentId) {
        const parent = allTasks.find(t => t.id === current!.parentId);
        if (!parent) break;
        treeIds.add(parent.id);
        current = parent;
    }

    return treeIds;
};

/**
 * Gets the root task of a hierarchy
 */
export const findRootTask = (taskId: string, allTasks: Task[]): Task | undefined => {
    let current = allTasks.find(t => t.id === taskId);
    while (current?.parentId) {
        const parent = allTasks.find(t => t.id === current!.parentId);
        if (!parent) break;
        current = parent;
    }
    return current;
};

// ==================== Recurring Task Operations ====================

/**
 * Generates recurring task instances based on a base task's recurrence pattern.
 * Pure function - returns array of new task instances.
 */
export const generateRecurringInstances = (baseTask: Task, allTasks: Task[] = []): Task[] => {
    if (!baseTask.isRecurring || !baseTask.recurrencePattern) return [];

    // Get subtree of the baseTask at the same date
    const getSubtree = (parentId: string): Task[] => {
        const children = allTasks.filter(t => t.parentId === parentId && t.date === baseTask.date);
        let subtree = [...children];
        children.forEach(child => {
            subtree = [...subtree, ...getSubtree(child.id)];
        });
        return subtree;
    };
    const baseSubtree = getSubtree(baseTask.id);

    const instances: Task[] = [];
    const startDate = parseDateOnly(baseTask.date);
    const endDate = baseTask.recurrenceEndDate ? parseDateOnly(baseTask.recurrenceEndDate) : new Date(startDate);
    if (!baseTask.recurrenceEndDate) endDate.setMonth(endDate.getMonth() + 3); // Default 3 months

    let currentDate = new Date(startDate);
    currentDate.setDate(currentDate.getDate() + 1); // Start from next occurrence

    while (currentDate <= endDate) {
        let shouldAdd = false;
        if (baseTask.recurrencePattern === RecurrencePattern.DAILY) shouldAdd = true;
        else if (baseTask.recurrencePattern === RecurrencePattern.WEEKLY) {
            if (currentDate.getDay() === startDate.getDay()) shouldAdd = true;
        } else if (baseTask.recurrencePattern === RecurrencePattern.WEEKDAYS) {
            const day = currentDate.getDay();
            if (day !== 0 && day !== 6) shouldAdd = true;
        } else if (baseTask.recurrencePattern === RecurrencePattern.MONTHLY) {
            if (currentDate.getDate() === startDate.getDate()) shouldAdd = true;
        }

        if (shouldAdd) {
            const dateStr = toDateStr(currentDate);
            const newRootId = generateId();

            // Clone the root task for this date
            instances.push({
                ...baseTask,
                id: newRootId,
                date: dateStr,
                recurringParentId: baseTask.id,
                isRecurring: true,
                createdAt: Date.now(),
                updatedAt: Date.now()
            });

            // Clone the subtree and link it to the new parent IDs
            const idMap: Record<string, string> = { [baseTask.id]: newRootId };
            baseSubtree.forEach(st => {
                const newStId = generateId();
                idMap[st.id] = newStId;
                instances.push({
                    ...st,
                    id: newStId,
                    parentId: idMap[st.parentId!] || null,
                    date: dateStr,
                    recurringParentId: st.id,
                    isRecurring: true,
                    createdAt: Date.now(),
                    updatedAt: Date.now()
                });
            });
        }
        currentDate.setDate(currentDate.getDate() + 1);
        if (instances.length > 500) break; // Safety break
    }
    return instances;
};
