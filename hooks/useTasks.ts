/**
 * useTasks - Comprehensive hook for task state management
 * 
 * Handles all task CRUD operations, recurring tasks, carry-over, and parent sync.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { Task, TaskStatus, RecurrencePattern, Project } from '../types';
import { generateId, getTodayStr, getStatusFromProgress, formatDateShort, addDaysToDateStr, parseDateOnly, toDateStr } from '../utils';
import * as taskService from '../services/taskService';
import type { AIApplyResult, AIOperation, AITaskDraft } from '../services/aiConversationService';
import { celebrateDayComplete, celebrateMilestone, isDayFullyCleared } from '../utils/confetti';
import { checkTaskMilestone, countAllCompleted } from '../utils/productivityUtils';

interface UseTasksOptions {
    userId: string | undefined;
    showToast: (message: string, type: 'success' | 'error' | 'info', duration?: number, action?: { label: string; onClick: () => void }) => void;
    onTaskCompleted?: (task: Task) => void;
    ensureProject?: (name: string) => Promise<Project | null>;
}

export function useTasks({ userId, showToast, onTaskCompleted, ensureProject }: UseTasksOptions) {
    const [tasks, setTasks] = useState<Task[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [celebration, setCelebration] = useState<{ id: number; clearedDate: string } | null>(null);

    const clearCelebration = useCallback(() => setCelebration(null), []);

    // Fetch tasks
    const refetchTasks = useCallback(async () => {
        if (!userId) return;
        setIsLoading(true);
        const { data, error } = await taskService.fetchTasks(userId);
        if (error) {
            console.error('Error fetching tasks:', error);
            showToast('Failed to load tasks', 'error');
        } else if (data) {
            setTasks(data);
        }
        setIsLoading(false);
    }, [userId, showToast]);

    // Fetch tasks on mount/user change
    useEffect(() => {
        if (userId) {
            refetchTasks();
        } else {
            setTasks([]);
        }
    }, [userId, refetchTasks]);

    // Day-complete celebration: edge-detects when a date becomes fully cleared.
    // Watching state (instead of individual mutation paths) covers every
    // completion route - checkbox, Kanban drag, subtask cascades via syncParents, etc.
    // Fires only when a task actually transitioned to COMPLETED, so loading,
    // deleting, or carrying tasks away never triggers it. A ~1.5s debounce keeps
    // multi-commit cascades from stacking shows; separate clears still celebrate.
    const prevTasksRef = useRef<Task[] | null>(null);
    const lastCelebrationRef = useRef<number>(0);
    const lastMilestoneShowRef = useRef<number>(0);

    useEffect(() => {
        const prev = prevTasksRef.current;
        prevTasksRef.current = tasks;
        if (!prev) return;

        const prevById = new Map(prev.map(t => [t.id, t]));

        // Dates where a task genuinely completed in this update
        const transitionedDates = new Set<string>();
        for (const t of tasks) {
            if (t.status !== TaskStatus.COMPLETED) continue;
            const before = prevById.get(t.id);
            if (before && before.status !== TaskStatus.COMPLETED) {
                transitionedDates.add(t.date);
            }
        }

        // Late-shift hero: completing anything between midnight and 5am
        if (transitionedDates.size > 0 && new Date().getHours() < 5) {
            showToast('Late-shift hero! 🦉 Nothing stops you.', 'info');
        }

        if (transitionedDates.size === 0) return;

        // Warming the winter theme: every genuine completion thaws the frost.
        window.dispatchEvent(new CustomEvent('zentask:thaw'));

        // All-time completion milestones (100 / 250 / 500 / 1000). Gated on a
        // real completion so loading history or syncing never looks like a jump.
        const milestone = checkTaskMilestone(countAllCompleted(prev), countAllCompleted(tasks));
        if (milestone !== null && Date.now() - lastMilestoneShowRef.current > 5000) {
            lastMilestoneShowRef.current = Date.now();
            celebrateMilestone();
            showToast(`${milestone} tasks completed all-time! You are unstoppable. 🏆`, 'success', 6000);
        }

        // Debounce cascade commits from a single user action
        if (Date.now() - lastCelebrationRef.current < 1500) return;

        const byDate = new Map<string, Task[]>();
        for (const t of tasks) {
            const list = byDate.get(t.date);
            if (list) list.push(t);
            else byDate.set(t.date, [t]);
        }

        for (const date of transitionedDates) {
            const dayTasks = byDate.get(date);
            if (!dayTasks || !isDayFullyCleared(dayTasks)) continue;

            const prevDayTasks = prev.filter(pt => pt.date === date);
            if (isDayFullyCleared(prevDayTasks)) continue;

            lastCelebrationRef.current = Date.now();
            celebrateDayComplete();
            setCelebration({ id: Date.now(), clearedDate: date });
            break;
        }
    }, [tasks]);

    // Sync parent task completion based on children
    const syncParents = useCallback((taskId: string, currentTasks: Task[]): Task[] => {
        const task = currentTasks.find(t => t.id === taskId);
        if (!task || !task.parentId) return currentTasks;

        const parent = currentTasks.find(t => t.id === task.parentId);
        if (!parent) return currentTasks;

        const subtasks = currentTasks.filter(t => t.parentId === parent.id && t.date === parent.date);
        const avgProgress = Math.round(subtasks.reduce((acc, s) => acc + (s.completion || 0), 0) / subtasks.length);
        const newStatus = getStatusFromProgress(avgProgress);

        const updatedTasks = currentTasks.map(t => {
            if (t.id === parent.id) {
                taskService.updateTaskInDb(parent.id, { completion: avgProgress, status: newStatus, updatedAt: Date.now() });
                return { ...t, completion: avgProgress, status: newStatus, updatedAt: Date.now() };
            }
            return t;
        });

        return syncParents(parent.id, updatedTasks);
    }, []);

    // Add a new task
    const addTask = useCallback(async (taskData: Omit<Task, 'id' | 'createdAt' | 'updatedAt' | 'user_id'>, onSuccess?: () => void) => {
        if (!userId) return;

        const newTask: Task = {
            ...taskData,
            id: generateId(),
            user_id: userId,
            createdAt: Date.now(),
            updatedAt: Date.now(),
        } as Task;

        const tasksToInsert: Task[] = [newTask];
        const recurringInstances = taskService.generateRecurringInstances(newTask, tasks);
        tasksToInsert.push(...recurringInstances);

        const { error } = await taskService.insertTasks(tasksToInsert);
        if (error) {
            console.error('Error adding task(s):', error);
            showToast('Failed to add task', 'error');
            return;
        }

        showToast(tasksToInsert.length > 1 ? `Added ${tasksToInsert.length} recurring tasks!` : 'Task created!', 'success');
        setTasks(prev => syncParents(newTask.id, [...prev, ...tasksToInsert]));
        onSuccess?.();
    }, [userId, tasks, showToast, syncParents]);

    // Update an existing task
    const updateTask = useCallback(async (id: string, updates: Partial<Task>, moveSubtasks = false) => {
        const originalTask = tasks.find(t => t.id === id);
        if (!originalTask) return;

        const finalUpdates = taskService.normalizeStatusAndCompletion(originalTask, updates);

        // Check for completion transition
        const wasNotCompleted = originalTask.status !== TaskStatus.COMPLETED;
        const isNowCompleted = finalUpdates.status === TaskStatus.COMPLETED ||
            (finalUpdates.completion !== undefined && finalUpdates.completion >= 100);

        // Prepare descendant updates if completing parent
        let descendantsToUpdate: string[] = [];
        if (wasNotCompleted && isNowCompleted) {
            const getDescendants = (parentId: string): string[] => {
                const children = tasks.filter(t => t.parentId === parentId && t.date === originalTask.date);
                let result = children.map(c => c.id);
                children.forEach(c => result = [...result, ...getDescendants(c.id)]);
                return result;
            };
            descendantsToUpdate = getDescendants(id);
        }

        // 1. Update the main task
        const { error } = await taskService.updateTaskInDb(id, finalUpdates);
        if (error) {
            console.error('Error updating task:', error);
            return;
        }

        // 2. Update descendants if needed
        if (descendantsToUpdate.length > 0) {
            const { error: descError } = await taskService.updateMultipleTasksInDb(descendantsToUpdate, {
                status: TaskStatus.COMPLETED,
                completion: 100,
            });

            if (descError) {
                console.error('Error updating descendants:', descError);
                showToast('Task completed, but failed to update subtasks', 'error');
            }
        }

        let addedRecurringInstances: Task[] = [];
        let updatedTreeInLocal: Task[] = [];

        // Handle transition to recurring
        if (updates.isRecurring && !originalTask.isRecurring) {
            const treeIds = taskService.collectTaskHierarchy(id, originalTask.date, tasks);
            let currentRoot = taskService.findRootTask(id, tasks);

            const recProps = {
                isRecurring: true,
                recurrencePattern: updates.recurrencePattern || originalTask.recurrencePattern,
                recurrenceEndDate: updates.recurrenceEndDate || originalTask.recurrenceEndDate,
                updatedAt: Date.now()
            };

            await taskService.updateMultipleTasksInDb(Array.from(treeIds), recProps);

            if (currentRoot) {
                const updatedRoot = { ...currentRoot, ...recProps } as Task;
                addedRecurringInstances = taskService.generateRecurringInstances(updatedRoot, tasks);

                if (addedRecurringInstances.length > 0) {
                    await taskService.insertTasks(addedRecurringInstances);
                    showToast(`Hierarchy is now recurring! Added ${addedRecurringInstances.length} task instances.`, 'success');
                }
            }

            updatedTreeInLocal = tasks.map(t => treeIds.has(t.id) ? { ...t, ...recProps } : t);
        }

        setTasks(prev => {
            let currentPool = updatedTreeInLocal.length > 0 ? updatedTreeInLocal : prev;

            // Apply main task update
            let updated = currentPool.map(t => t.id === id ? { ...t, ...finalUpdates, updatedAt: Date.now() } : t);

            // Apply descendant updates
            if (descendantsToUpdate.length > 0) {
                updated = updated.map(t =>
                    descendantsToUpdate.includes(t.id)
                        ? { ...t, status: TaskStatus.COMPLETED, completion: 100, updatedAt: Date.now() }
                        : t
                );
            }

            if (addedRecurringInstances.length > 0) {
                updated = [...updated, ...addedRecurringInstances];
            }

            if (moveSubtasks) {
                const tasksToMove = prev.filter(t => t.parentId === id && t.date === prev.find(p => p.id === id)?.date);
                tasksToMove.forEach(t => {
                    taskService.updateTaskInDb(t.id, {
                        status: finalUpdates.status || t.status,
                        completion: finalUpdates.completion !== undefined ? finalUpdates.completion : t.completion,
                    });
                });

                updated = updated.map(t => t.parentId === id && t.date === prev.find(p => p.id === id)?.date
                    ? { ...t, status: finalUpdates.status || t.status, completion: finalUpdates.completion ?? t.completion, updatedAt: Date.now() }
                    : t);
            }

            return syncParents(id, updated);
        });

        // Handle completion callback
        if (wasNotCompleted && isNowCompleted) {
            const completedTask = { ...originalTask, ...finalUpdates, updatedAt: Date.now() };
            if (onTaskCompleted) {
                showToast(`"${originalTask.title}" completed! ✅`, 'success', 5000, {
                    label: 'Add Review →',
                    onClick: () => onTaskCompleted(completedTask)
                });
            } else {
                showToast(`"${originalTask.title}" completed! ✅`, 'success');
            }
        } else {
            showToast('Task updated', 'success');
        }
    }, [tasks, showToast, syncParents, onTaskCompleted]);

    // Delete a task
    const deleteTask = useCallback(async (
        id: string,
        deleteType: 'one' | 'all' | 'following' = 'one',
        confirmed = false,
        onNeedConfirmation?: (config: { id: string; title: string }) => void,
        onNeedRecurringChoice?: (config: { id: string; title: string }) => void
    ) => {
        const task = tasks.find(t => t.id === id);
        if (!task) return;

        if (task.isRecurring && !confirmed) {
            onNeedRecurringChoice?.({ id, title: task.title });
            return;
        }

        if (!confirmed) {
            onNeedConfirmation?.({ id, title: task.title });
            return;
        }

        const deleteRecursiveDB = async (t: Task) => {
            await taskService.deleteTaskFromDb(t.id);
            const children = tasks.filter(c => c.parentId === t.id && c.date === t.date);
            for (const child of children) {
                await deleteRecursiveDB(child);
            }
        };

        const deleteRecursiveLocal = (taskId: string, date: string, currentTasks: Task[]): Task[] => {
            const children = currentTasks.filter(t => t.parentId === taskId && t.date === date);
            let filtered = currentTasks.filter(t => t.id !== taskId);
            for (const child of children) {
                filtered = deleteRecursiveLocal(child.id, date, filtered);
            }
            return filtered;
        };

        if (task.isRecurring && deleteType !== 'one') {
            const baseTaskId = task.recurringParentId || task.id;

            if (deleteType === 'all') {
                // Bulk delete: first all instances (children of the parent), then the parent itself
                const instanceIds = tasks
                    .filter(t => t.recurringParentId === baseTaskId)
                    .map(t => t.id);
                await taskService.deleteTasksFromDb(instanceIds);
                await taskService.deleteTaskFromDb(baseTaskId);

                setTasks(prev => prev.filter(t => t.id !== baseTaskId && t.recurringParentId !== baseTaskId));
                showToast('Recurring series deleted', 'success');
            } else if (deleteType === 'following') {
                const targetDate = task.date;

                // 1. Delete instances from DB
                const instanceIds = tasks
                    .filter(t => t.recurringParentId === baseTaskId && t.date >= targetDate)
                    .map(t => t.id);
                await taskService.deleteTasksFromDb(instanceIds);

                // 2. Delete base task if it matches date criteria
                const baseTask = tasks.find(t => t.id === baseTaskId);
                if (baseTask && baseTask.date >= targetDate) {
                    await taskService.deleteTaskFromDb(baseTaskId);
                }

                // 3. Update base task end date if it survives
                if (baseTask && baseTask.date < targetDate) {
                    const prevDateStr = addDaysToDateStr(targetDate, -1);
                    await taskService.updateTaskInDb(baseTaskId, { recurrenceEndDate: prevDateStr });
                }

                setTasks(prev => {
                    // Filter out deleted tasks locally
                    let updated = prev.filter(t => 
                        !(t.recurringParentId === baseTaskId && t.date >= targetDate) &&
                        !(t.id === baseTaskId && t.date >= targetDate)
                    );

                    // Update base task end date locally if it survived
                    if (baseTask && baseTask.date < targetDate) {
                        const prevDateStr = addDaysToDateStr(targetDate, -1);
                        updated = updated.map(t => t.id === baseTaskId ? { ...t, recurrenceEndDate: prevDateStr, updatedAt: Date.now() } : t);
                    }
                    return updated;
                });
                showToast('This and following instances deleted', 'success');
            }
        } else {
            await deleteRecursiveDB(task);
            setTasks(prev => deleteRecursiveLocal(id, task.date, prev));
            showToast('Task deleted', 'success');
        }
    }, [tasks, showToast]);

    // Carry over an incomplete task to a new date
    const carryOverTask = useCallback(async (id: string, newDate: string, reason?: string) => {
        if (!userId) return;
        const original = tasks.find(t => t.id === id);
        if (!original || original.completion >= 100) return;

        const { error } = await taskService.carryOverTaskInDb(id, newDate, reason);
        if (error) {
            console.error('Error carrying over task:', error);
            showToast('Failed to carry over task', 'error');
            return;
        }

        await refetchTasks();
        showToast(`Task carried over to ${formatDateShort(newDate)}`, 'success');
    }, [userId, tasks, showToast, refetchTasks]);

    // Extend recurring series
    const extendRecurringSeries = useCallback(async (taskId: string, additionalOccurrences: number) => {
        if (!userId) return;

        const task = tasks.find(t => t.id === taskId);
        if (!task) return;

        const parentId = task.recurringParentId || task.id;
        const templateTask = tasks.find(t => t.id === parentId);
        if (!templateTask || !templateTask.recurrencePattern) return;

        const seriesInstances = tasks.filter(t => t.id === parentId || t.recurringParentId === parentId);
        const lastInstance = seriesInstances.reduce((latest, t) => t.date > latest.date ? t : latest);

        const pattern = templateTask.recurrencePattern;
        const newInstances: Task[] = [];
        let currentDate = parseDateOnly(lastInstance.date);
        let addedCount = 0;

        const getSubtree = (pId: string, date: string): Task[] => {
            const children = tasks.filter(t => t.parentId === pId && t.date === date);
            let subtree = [...children];
            children.forEach(child => { subtree = [...subtree, ...getSubtree(child.id, date)]; });
            return subtree;
        };
        const templateSubtree = getSubtree(templateTask.id, templateTask.date);

        while (addedCount < additionalOccurrences) {
            currentDate.setDate(currentDate.getDate() + 1);
            let shouldAdd = false;

            if (pattern === RecurrencePattern.DAILY) shouldAdd = true;
            else if (pattern === RecurrencePattern.WEEKLY && currentDate.getDay() === parseDateOnly(templateTask.date).getDay()) shouldAdd = true;
            else if (pattern === RecurrencePattern.WEEKDAYS && currentDate.getDay() !== 0 && currentDate.getDay() !== 6) shouldAdd = true;
            else if (pattern === RecurrencePattern.MONTHLY && currentDate.getDate() === parseDateOnly(templateTask.date).getDate()) shouldAdd = true;

            if (shouldAdd) {
                const dateStr = toDateStr(currentDate);
                const newRootId = generateId();

                newInstances.push({
                    ...templateTask, id: newRootId, user_id: userId, date: dateStr, status: TaskStatus.TODO, completion: 0,
                    recurringParentId: templateTask.id, isRecurring: true, createdAt: Date.now(), updatedAt: Date.now()
                } as Task);

                const idMap: Record<string, string> = { [templateTask.id]: newRootId };
                templateSubtree.forEach(st => {
                    const newStId = generateId();
                    idMap[st.id] = newStId;
                    newInstances.push({
                        ...st, id: newStId, user_id: userId, parentId: idMap[st.parentId!] || null, date: dateStr,
                        status: TaskStatus.TODO, completion: 0, recurringParentId: st.id, isRecurring: true,
                        createdAt: Date.now(), updatedAt: Date.now()
                    } as Task);
                });
                addedCount++;
            }

            if (currentDate.getFullYear() > new Date().getFullYear() + 2) break;
        }

        if (newInstances.length > 0) {
            const { error } = await taskService.insertTasks(newInstances);
            if (error) {
                showToast('Failed to extend recurring series', 'error');
                return;
            }
            setTasks(prev => [...prev, ...newInstances]);
            showToast(`Extended series by ${addedCount} occurrences`, 'success');
        }
    }, [userId, tasks, showToast]);

    // End recurring series
    const endRecurringSeries = useCallback(async (taskId: string) => {
        const task = tasks.find(t => t.id === taskId);
        if (!task) return;

        const parentId = task.recurringParentId || task.id;
        const today = getTodayStr();

        const { error } = await taskService.updateTaskInDb(parentId, { recurrenceEndDate: today });
        if (error) {
            showToast('Failed to end recurring series', 'error');
            return;
        }

        setTasks(prev => prev.map(t => t.id === parentId ? { ...t, recurrenceEndDate: today, updatedAt: Date.now() } : t));
        showToast('Recurring series ended', 'success');
    }, [tasks, showToast]);

    // Apply the operations an AI turn proposed, then resync from the server so
    // cascaded deletes and server-side normalization land in state too.
    // Projects in the operations are names: resolve them (case-insensitive) to
    // existing projects, or create them on the fly before touching tasks.
    const applyAIOperations = useCallback(async (
        operations: AIOperation[],
        taskDate: string
    ): Promise<AIApplyResult> => {
        const result: AIApplyResult = { applied: [], failed: [] };
        if (!userId) return result;

        const projectIdCache = new Map<string, { id: string | null; error?: string }>();

        const resolveProjectName = async (rawName: string): Promise<{ id: string | null; error?: string }> => {
            const name = rawName.trim();
            if (!name) return { id: null };
            const key = name.toLowerCase();
            const cached = projectIdCache.get(key);
            if (cached) return cached;
            const project = ensureProject ? await ensureProject(name) : null;
            const resolved = project
                ? { id: project.id }
                : { id: null, error: `Could not find or create project "${name}"` };
            projectIdCache.set(key, resolved);
            return resolved;
        };

        const buildTaskTree = async (
            draft: AITaskDraft,
            parentId: string | null,
            fallbackDate: string,
            inheritedProjectId: string | null
        ): Promise<Task[]> => {
            let projectId = inheritedProjectId;
            const draftProject = draft.project?.trim();
            if (draftProject) {
                const resolved = await resolveProjectName(draftProject);
                if (!resolved.id) throw new Error(resolved.error);
                projectId = resolved.id;
            }
            const taskId = generateId();
            const date = draft.date || fallbackDate;
            const task: Task = {
                id: taskId, user_id: userId, title: draft.title, description: draft.description || '',
                projectId,
                date, startTime: draft.startTime || '', duration: draft.duration || 0,
                status: TaskStatus.TODO, completion: 0, priority: draft.priority,
                parentId, createdAt: Date.now(), updatedAt: Date.now(),
                categoryId: draft.categoryId || null,
                isRecurring: draft.isRecurring || false,
                recurrencePattern: draft.recurrencePattern,
                recurrenceEndDate: draft.recurrenceEndDate,
            } as Task;
            const subtasks: Task[] = [];
            for (const sub of draft.subtasks || []) {
                subtasks.push(...await buildTaskTree(sub, taskId, date, projectId));
            }
            return [task, ...subtasks];
        };

        for (const operation of operations) {
            if (operation.action === 'CREATE') {
                let created: Task[];
                try {
                    created = await buildTaskTree(operation.task, operation.parentId ?? null, taskDate, null);
                } catch (err) {
                    result.failed.push({
                        action: 'CREATE',
                        title: operation.task.title,
                        error: err instanceof Error ? err.message : 'Failed to resolve project',
                    });
                    continue;
                }
                const { error } = await taskService.insertTasks(created);
                if (error) {
                    result.failed.push({ action: 'CREATE', title: operation.task.title, error: error.message });
                } else {
                    result.applied.push({
                        action: 'CREATE',
                        title: operation.task.title,
                        ids: created.map((task) => task.id),
                    });
                }
            } else if (operation.action === 'UPDATE') {
                const changes = operation.changes as unknown as Record<string, unknown>;
                const { project: projectChange, ...rest } = changes;
                const patch: Partial<Task> = { ...(rest as Partial<Task>) };
                if (projectChange !== undefined) {
                    if (projectChange === null || (typeof projectChange === 'string' && !projectChange.trim())) {
                        patch.projectId = null;
                    } else if (typeof projectChange === 'string') {
                        const resolved = await resolveProjectName(projectChange);
                        if (!resolved.id) {
                            result.failed.push({
                                action: 'UPDATE',
                                taskId: operation.taskId,
                                error: resolved.error || 'Failed to resolve project',
                            });
                            continue;
                        }
                        patch.projectId = resolved.id;
                    }
                }
                const { error } = await taskService.updateTaskInDb(operation.taskId, patch);
                if (error) {
                    result.failed.push({ action: 'UPDATE', taskId: operation.taskId, error: error.message });
                } else {
                    result.applied.push({ action: 'UPDATE', taskId: operation.taskId });
                }
            } else {
                const { error } = await taskService.deleteTaskFromDb(operation.taskId);
                if (error && error.status !== 404) {
                    result.failed.push({ action: 'DELETE', taskId: operation.taskId, error: error.message });
                } else {
                    result.applied.push({ action: 'DELETE', taskId: operation.taskId });
                }
            }
        }

        if (result.applied.length > 0) await refetchTasks();
        return result;
    }, [userId, refetchTasks, ensureProject]);

    // Reparent a task - change its parentId
    const reparentTask = useCallback(async (taskId: string, newParentId: string | null) => {
        if (!userId) return;

        const task = tasks.find(t => t.id === taskId);
        if (!task) return;

        // Prevent circular reference - can't parent to own descendant
        if (newParentId) {
            const isDescendant = (parentId: string | null): boolean => {
                if (!parentId) return false;
                if (parentId === taskId) return true;
                const parent = tasks.find(t => t.id === parentId);
                return parent ? isDescendant(parent.parentId) : false;
            };
            if (isDescendant(newParentId)) {
                showToast('Cannot move task to its own descendant', 'error');
                return;
            }
        }

        // Optimistic update
        setTasks(prev => prev.map(t =>
            t.id === taskId ? { ...t, parentId: newParentId, updatedAt: Date.now() } : t
        ));

        const { error } = await taskService.updateTaskInDb(taskId, { parentId: newParentId });

        if (error) {
            console.error('Error reparenting task:', error);
            showToast('Failed to move task', 'error');
            // Revert
            setTasks(prev => prev.map(t =>
                t.id === taskId ? { ...t, parentId: task.parentId } : t
            ));
        } else {
            showToast(newParentId ? 'Task moved' : 'Task made root', 'success');
        }
    }, [userId, tasks, showToast]);

    return {
        tasks,
        setTasks,
        isLoading,
        celebration,
        clearCelebration,
        addTask,
        updateTask,
        deleteTask,
        carryOverTask,
        extendRecurringSeries,
        endRecurringSeries,
        applyAIOperations,
        syncParents,
        reparentTask,
        refetchTasks
    };
}
