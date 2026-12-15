import { useState, useEffect, useCallback, useRef } from 'react';
import type { Project, ProjectMilestone } from '../types';
import * as projectService from '../services/projectService';
import type { MilestoneInput, ProjectInput } from '../services/projectService';

interface UseProjectsOptions {
    userId: string | undefined;
    showToast?: (message: string, type: 'success' | 'error' | 'info') => void;
}

const sortMilestones = (milestones: ProjectMilestone[]): ProjectMilestone[] =>
    [...milestones].sort((a, b) => {
        if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate);
        if (a.dueDate && !b.dueDate) return -1;
        if (!a.dueDate && b.dueDate) return 1;
        return a.createdAt - b.createdAt;
    });

export function useProjects({ userId, showToast }: UseProjectsOptions) {
    const [projects, setProjects] = useState<Project[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const projectsRef = useRef<Project[]>([]);

    const replaceProjects = useCallback((updater: (prev: Project[]) => Project[]) => {
        setProjects(prev => {
            const next = updater(prev);
            projectsRef.current = next;
            return next;
        });
    }, []);

    const fetchProjects = useCallback(async () => {
        if (!userId) return;
        setIsLoading(true);
        const { data, error } = await projectService.fetchProjects();
        if (error) {
            console.error('Error fetching projects:', error.message);
        } else if (data) {
            replaceProjects(() => data);
        }
        setIsLoading(false);
    }, [userId, replaceProjects]);

    useEffect(() => {
        if (userId) {
            fetchProjects();
        } else {
            replaceProjects(() => []);
        }
    }, [userId, fetchProjects, replaceProjects]);

    const createProject = useCallback(async (
        input: ProjectInput,
        options?: { silent?: boolean }
    ): Promise<Project | null> => {
        if (!userId) return null;
        const { data, error } = await projectService.createProject(input);
        if (error || !data) {
            if (!options?.silent) showToast?.(error?.message || 'Failed to create project', 'error');
            return null;
        }
        replaceProjects(prev => [...prev, data]);
        if (!options?.silent) showToast?.('Project created', 'success');
        return data;
    }, [userId, showToast, replaceProjects]);

    // Used by the AI apply path: reuse a matching project (case-insensitive)
    // or create it on the fly without a success toast per task.
    const ensureProject = useCallback(async (name: string): Promise<Project | null> => {
        if (!userId) return null;
        const cleaned = name.trim();
        if (!cleaned) return null;
        const findExisting = () =>
            projectsRef.current.find(p => p.name.toLowerCase() === cleaned.toLowerCase());
        const existing = findExisting();
        if (existing) return existing;

        const { data, error } = await projectService.createProject({ name: cleaned });
        if (error || !data) {
            return findExisting() ?? null;
        }
        replaceProjects(prev =>
            prev.some(p => p.id === data.id) ? prev : [...prev, data]
        );
        return data;
    }, [userId, replaceProjects]);

    const updateProject = useCallback(async (
        id: string,
        updates: Partial<ProjectInput>
    ): Promise<Project | null> => {
        const { data, error } = await projectService.updateProject(id, updates);
        if (error || !data) {
            showToast?.(error?.message || 'Failed to update project', 'error');
            return null;
        }
        replaceProjects(prev => prev.map(p => (p.id === id ? data : p)));
        showToast?.('Project updated', 'success');
        return data;
    }, [showToast, replaceProjects]);

    const removeProject = useCallback(async (id: string): Promise<boolean> => {
        const { error } = await projectService.deleteProject(id);
        if (error) {
            showToast?.(error.message || 'Failed to delete project', 'error');
            return false;
        }
        replaceProjects(prev => prev.filter(p => p.id !== id));
        showToast?.('Project deleted', 'success');
        return true;
    }, [showToast, replaceProjects]);

    const patchMilestones = useCallback((projectId: string, updater: (milestones: ProjectMilestone[]) => ProjectMilestone[]) => {
        replaceProjects(prev => prev.map(project =>
            project.id === projectId
                ? { ...project, milestones: sortMilestones(updater(project.milestones)) }
                : project
        ));
    }, [replaceProjects]);

    const addMilestone = useCallback(async (
        projectId: string,
        input: MilestoneInput
    ): Promise<ProjectMilestone | null> => {
        const { data, error } = await projectService.addMilestone(projectId, input);
        if (error || !data) {
            showToast?.(error?.message || 'Failed to add milestone', 'error');
            return null;
        }
        patchMilestones(projectId, list => [...list, data]);
        return data;
    }, [showToast, patchMilestones]);

    const updateMilestone = useCallback(async (
        projectId: string,
        milestoneId: string,
        updates: Partial<MilestoneInput>
    ): Promise<ProjectMilestone | null> => {
        const { data, error } = await projectService.updateMilestone(projectId, milestoneId, updates);
        if (error || !data) {
            showToast?.(error?.message || 'Failed to update milestone', 'error');
            return null;
        }
        patchMilestones(projectId, list => list.map(m => (m.id === milestoneId ? data : m)));
        return data;
    }, [showToast, patchMilestones]);

    const removeMilestone = useCallback(async (
        projectId: string,
        milestoneId: string
    ): Promise<boolean> => {
        const { error } = await projectService.deleteMilestone(projectId, milestoneId);
        if (error) {
            showToast?.(error.message || 'Failed to delete milestone', 'error');
            return false;
        }
        patchMilestones(projectId, list => list.filter(m => m.id !== milestoneId));
        showToast?.('Milestone deleted', 'success');
        return true;
    }, [showToast, patchMilestones]);

    return {
        projects,
        isLoading,
        createProject,
        ensureProject,
        updateProject,
        removeProject,
        addMilestone,
        updateMilestone,
        removeMilestone,
        refreshProjects: fetchProjects,
    };
}
