/**
 * Productivity statistics utilities.
 *
 * XP, rank and streak displays come from GET /users/me/stats; these helpers
 * remain for local edge detection (milestone celebration, header fallback).
 */

import { Task, TaskStatus } from '../types';

export const TASK_MILESTONES = [100, 250, 500, 1000];

export const countAllCompleted = (tasks: Task[]): number =>
    tasks.reduce((n, t) => (t.status === TaskStatus.COMPLETED ? n + 1 : n), 0);

/**
 * Returns the milestone just crossed between two completion counts, if any.
 */
export const checkTaskMilestone = (prevCount: number, newCount: number): number | null => {
    for (const m of [...TASK_MILESTONES].sort((a, b) => b - a)) {
        if (newCount >= m && prevCount < m) return m;
    }
    return null;
};

/**
 * Consecutive days ending today (or yesterday, if today has none yet) that
 * each have at least one completed task.
 */
export const getCurrentStreak = (tasks: Task[]): number => {
    const completedDates = new Set(
        tasks.filter(t => t.status === TaskStatus.COMPLETED).map(t => t.date)
    );
    if (completedDates.size === 0) return 0;

    const fmt = (d: Date) => d.toISOString().split('T')[0];
    const cursor = new Date();
    if (!completedDates.has(fmt(cursor))) cursor.setDate(cursor.getDate() - 1);

    let streak = 0;
    while (completedDates.has(fmt(cursor))) {
        streak++;
        cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
};
