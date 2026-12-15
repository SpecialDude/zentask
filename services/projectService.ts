import { request, toServiceError as toError } from './apiClient';
import type { ServiceError } from './apiClient';
import type { Project, ProjectMilestone, ProjectStatus } from '../types';

export interface ProjectInput {
    name: string;
    description?: string | null;
    color?: string;
    status?: ProjectStatus;
    startDate?: string | null;
    targetDate?: string | null;
}

export interface MilestoneInput {
    title: string;
    dueDate?: string | null;
    completed?: boolean;
}

export interface ServiceResult<T> {
    data: T | null;
    error: ServiceError | null;
}

const projectPath = (id: string) => `/projects/${encodeURIComponent(id)}`;
const milestonePath = (projectId: string, milestoneId: string) =>
    `${projectPath(projectId)}/milestones/${encodeURIComponent(milestoneId)}`;

const cleanProjectInput = (input: ProjectInput) => ({
    name: input.name.trim(),
    description: input.description?.trim() || null,
    color: input.color,
    status: input.status,
    startDate: input.startDate || null,
    targetDate: input.targetDate || null,
});

export const fetchProjects = async (): Promise<ServiceResult<Project[]>> => {
    try {
        return { data: await request<Project[]>('/projects'), error: null };
    } catch (error) {
        return { data: null, error: toError(error) };
    }
};

export const createProject = async (input: ProjectInput): Promise<ServiceResult<Project>> => {
    try {
        return {
            data: await request<Project>('/projects', {
                method: 'POST',
                body: cleanProjectInput(input),
            }),
            error: null,
        };
    } catch (error) {
        return { data: null, error: toError(error) };
    }
};

export const updateProject = async (
    id: string,
    updates: Partial<ProjectInput>
): Promise<ServiceResult<Project>> => {
    const body: Record<string, unknown> = {};
    if (updates.name !== undefined) body.name = updates.name.trim();
    if (updates.description !== undefined) body.description = updates.description?.trim() || null;
    if (updates.color !== undefined) body.color = updates.color;
    if (updates.status !== undefined) body.status = updates.status;
    if (updates.startDate !== undefined) body.startDate = updates.startDate || null;
    if (updates.targetDate !== undefined) body.targetDate = updates.targetDate || null;
    try {
        return {
            data: await request<Project>(projectPath(id), { method: 'PATCH', body }),
            error: null,
        };
    } catch (error) {
        return { data: null, error: toError(error) };
    }
};

export const deleteProject = async (id: string): Promise<ServiceResult<null>> => {
    try {
        await request(projectPath(id), { method: 'DELETE' });
        return { data: null, error: null };
    } catch (error) {
        return { data: null, error: toError(error) };
    }
};

export const addMilestone = async (
    projectId: string,
    input: MilestoneInput
): Promise<ServiceResult<ProjectMilestone>> => {
    try {
        return {
            data: await request<ProjectMilestone>(`${projectPath(projectId)}/milestones`, {
                method: 'POST',
                body: {
                    title: input.title.trim(),
                    dueDate: input.dueDate || null,
                    ...(input.completed !== undefined ? { completed: input.completed } : {}),
                },
            }),
            error: null,
        };
    } catch (error) {
        return { data: null, error: toError(error) };
    }
};

export const updateMilestone = async (
    projectId: string,
    milestoneId: string,
    updates: Partial<MilestoneInput>
): Promise<ServiceResult<ProjectMilestone>> => {
    const body: Record<string, unknown> = {};
    if (updates.title !== undefined) body.title = updates.title.trim();
    if (updates.dueDate !== undefined) body.dueDate = updates.dueDate || null;
    if (updates.completed !== undefined) body.completed = updates.completed;
    try {
        return {
            data: await request<ProjectMilestone>(milestonePath(projectId, milestoneId), {
                method: 'PATCH',
                body,
            }),
            error: null,
        };
    } catch (error) {
        return { data: null, error: toError(error) };
    }
};

export const deleteMilestone = async (
    projectId: string,
    milestoneId: string
): Promise<ServiceResult<null>> => {
    try {
        await request(milestonePath(projectId, milestoneId), { method: 'DELETE' });
        return { data: null, error: null };
    } catch (error) {
        return { data: null, error: toError(error) };
    }
};
