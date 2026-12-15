import React, { useEffect, useMemo, useState } from 'react';
import { Project, ProjectMilestone, ProjectStatus, Task, TaskCategory, TaskStatus } from '../../types';
import type { MilestoneInput, ProjectInput } from '../../services/projectService';
import { formatDateLabel, scrollInputIntoView } from '../../utils';
import ConfirmationModal from '../ConfirmationModal';
import TaskItem from '../tasks/TaskItem';
import ProjectModal from './ProjectModal';

interface ProjectsPageProps {
  projects: Project[];
  tasks: Task[];
  categories: TaskCategory[];
  isLoading: boolean;
  onViewTask: (t: Task) => void;
  onEditTask: (t: Task) => void;
  onUpdateTask: (id: string, updates: Partial<Task>) => Promise<void> | void;
  onDeleteTask: (id: string) => void;
  onAddSubtask: (parentId: string) => void;
  onCarryOver: (id: string, newDate: string, reason?: string) => Promise<void> | void;
  onExtendSeries: (t: Task) => void;
  onReparent?: (taskId: string, newParentId: string | null) => void;
  onCreateProject: (input: ProjectInput) => Promise<Project | null>;
  onUpdateProject: (id: string, updates: Partial<ProjectInput>) => Promise<Project | null>;
  onDeleteProject: (id: string) => Promise<boolean>;
  onAddMilestone: (projectId: string, input: MilestoneInput) => Promise<ProjectMilestone | null>;
  onUpdateMilestone: (
    projectId: string,
    milestoneId: string,
    updates: Partial<MilestoneInput>
  ) => Promise<ProjectMilestone | null>;
  onRemoveMilestone: (projectId: string, milestoneId: string) => Promise<boolean>;
  onAddTaskToProject: (projectId: string) => void;
}

interface ProjectStats {
  total: number;
  completed: number;
  progress: number;
}

const STATUS_META: Record<ProjectStatus, { label: string; className: string }> = {
  [ProjectStatus.ACTIVE]: {
    label: 'Active',
    className: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-900/20 dark:text-emerald-400',
  },
  [ProjectStatus.PAUSED]: {
    label: 'Paused',
    className: 'bg-amber-50 text-amber-600 dark:bg-amber-900/20 dark:text-amber-400',
  },
  [ProjectStatus.COMPLETED]: {
    label: 'Completed',
    className: 'bg-blue-50 text-blue-600 dark:bg-blue-900/20 dark:text-blue-400',
  },
};

const StatusBadge: React.FC<{ status: ProjectStatus }> = ({ status }) => {
  const meta = STATUS_META[status] ?? STATUS_META[ProjectStatus.ACTIVE];
  return (
    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${meta.className}`}>
      {meta.label}
    </span>
  );
};

const ProjectsPage: React.FC<ProjectsPageProps> = ({
  projects,
  tasks,
  categories,
  isLoading,
  onViewTask,
  onEditTask,
  onUpdateTask,
  onDeleteTask,
  onAddSubtask,
  onCarryOver,
  onExtendSeries,
  onReparent,
  onCreateProject,
  onUpdateProject,
  onDeleteProject,
  onAddMilestone,
  onUpdateMilestone,
  onRemoveMilestone,
  onAddTaskToProject,
}) => {
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | undefined>(undefined);
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);

  // Milestone add form
  const [newMilestoneTitle, setNewMilestoneTitle] = useState('');
  const [newMilestoneDate, setNewMilestoneDate] = useState('');
  const [addingMilestone, setAddingMilestone] = useState(false);

  // Milestone inline edit
  const [editingMilestoneId, setEditingMilestoneId] = useState<string | null>(null);
  const [editMilestoneTitle, setEditMilestoneTitle] = useState('');
  const [editMilestoneDate, setEditMilestoneDate] = useState('');
  const [savingMilestone, setSavingMilestone] = useState(false);

  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) ?? null,
    [projects, selectedProjectId]
  );

  useEffect(() => {
    if (selectedProjectId && !projects.some((p) => p.id === selectedProjectId)) {
      setSelectedProjectId(null);
    }
  }, [projects, selectedProjectId]);

  useEffect(() => {
    setNewMilestoneTitle('');
    setNewMilestoneDate('');
    setEditingMilestoneId(null);
  }, [selectedProjectId]);

  // Counts come from the live task list so they stay accurate after task edits.
  const statsByProject = useMemo(() => {
    const map = new Map<string, ProjectStats>();
    for (const project of projects) {
      map.set(project.id, { total: 0, completed: 0, progress: 0 });
    }
    for (const task of tasks) {
      if (!task.projectId || task.status === TaskStatus.CANCELLED) continue;
      const entry = map.get(task.projectId);
      if (!entry) continue;
      entry.total += 1;
      if (task.status === TaskStatus.COMPLETED) entry.completed += 1;
    }
    for (const entry of map.values()) {
      entry.progress = entry.total ? Math.round((entry.completed * 100) / entry.total) : 0;
    }
    return map;
  }, [projects, tasks]);

  const selectedTasksByDate = useMemo(() => {
    if (!selectedProject) return [] as Array<[string, Task[]]>;
    const projectTasks = tasks.filter((t) => t.projectId === selectedProject.id);
    const ids = new Set(projectTasks.map((t) => t.id));
    const roots = projectTasks.filter((t) => !t.parentId || !ids.has(t.parentId));
    const byDate = new Map<string, Task[]>();
    for (const task of roots) {
      const list = byDate.get(task.date);
      if (list) list.push(task);
      else byDate.set(task.date, [task]);
    }
    return Array.from(byDate.entries()).sort(([a], [b]) => b.localeCompare(a));
  }, [tasks, selectedProject]);

  const openCreateModal = () => {
    setEditingProject(undefined);
    setIsProjectModalOpen(true);
  };

  const openEditModal = (project: Project) => {
    setEditingProject(project);
    setIsProjectModalOpen(true);
  };

  const handleSaveProject = async (input: ProjectInput) => {
    if (editingProject) return onUpdateProject(editingProject.id, input);
    return onCreateProject(input);
  };

  const confirmDeleteProject = async () => {
    if (!deleteTarget) return;
    const targetId = deleteTarget.id;
    setDeleteTarget(null);
    const success = await onDeleteProject(targetId);
    if (success && selectedProjectId === targetId) setSelectedProjectId(null);
  };

  const handleAddMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProject || !newMilestoneTitle.trim() || addingMilestone) return;
    setAddingMilestone(true);
    const created = await onAddMilestone(selectedProject.id, {
      title: newMilestoneTitle.trim(),
      dueDate: newMilestoneDate || null,
    });
    setAddingMilestone(false);
    if (created) {
      setNewMilestoneTitle('');
      setNewMilestoneDate('');
    }
  };

  const startEditMilestone = (milestone: ProjectMilestone) => {
    setEditingMilestoneId(milestone.id);
    setEditMilestoneTitle(milestone.title);
    setEditMilestoneDate(milestone.dueDate || '');
  };

  const cancelEditMilestone = () => {
    setEditingMilestoneId(null);
    setEditMilestoneTitle('');
    setEditMilestoneDate('');
  };

  const handleSaveMilestone = async (e: React.FormEvent, milestoneId: string) => {
    e.preventDefault();
    if (!selectedProject || !editMilestoneTitle.trim() || savingMilestone) return;
    setSavingMilestone(true);
    const updated = await onUpdateMilestone(selectedProject.id, milestoneId, {
      title: editMilestoneTitle.trim(),
      dueDate: editMilestoneDate || null,
    });
    setSavingMilestone(false);
    if (updated) cancelEditMilestone();
  };

  if (selectedProject) {
    const stats = statsByProject.get(selectedProject.id) ?? { total: 0, completed: 0, progress: 0 };
    const milestones = selectedProject.milestones || [];
    const completedMilestones = milestones.filter((m) => m.completed).length;

    return (
      <div className="max-w-5xl mx-auto space-y-6 pb-12">
        <button
          onClick={() => setSelectedProjectId(null)}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-primary transition-colors"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
            <path fillRule="evenodd" d="M9.707 16.707a1 1 0 01-1.414 0l-6-6a1 1 0 010-1.414l6-6a1 1 0 011.414 1.414L5.414 9H17a1 1 0 110 2H5.414l4.293 4.293a1 1 0 010 1.414z" clipRule="evenodd" />
          </svg>
          All Projects
        </button>

        <div className="bg-white dark:bg-slate-900 rounded-[2rem] border border-slate-100 dark:border-slate-800 shadow-sm p-6 md:p-8 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <div className="mt-1.5 w-4 h-4 rounded-full flex-shrink-0" style={{ backgroundColor: selectedProject.color }} />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-2xl font-black break-words">{selectedProject.name}</h2>
                  <StatusBadge status={selectedProject.status} />
                </div>
                {selectedProject.description && (
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 whitespace-pre-wrap">{selectedProject.description}</p>
                )}
                {(selectedProject.startDate || selectedProject.targetDate) && (
                  <div className="flex flex-wrap items-center gap-4 mt-2 text-xs text-slate-500">
                    {selectedProject.startDate && (
                      <span>Start: <strong className="text-slate-700 dark:text-slate-300">{formatDateLabel(selectedProject.startDate)}</strong></span>
                    )}
                    {selectedProject.targetDate && (
                      <span>Target: <strong className="text-slate-700 dark:text-slate-300">{formatDateLabel(selectedProject.targetDate)}</strong></span>
                    )}
                  </div>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap flex-shrink-0">
              <button
                onClick={() => onAddTaskToProject(selectedProject.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-primary hover:bg-indigo-700 text-white text-xs font-bold shadow-lg shadow-primary/20 transition-all active:scale-95"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M10 5a1 1 0 011 1v3h3a1 1 0 110 2h-3v3a1 1 0 11-2 0v-3H6a1 1 0 110-2h3V6a1 1 0 011-1z" clipRule="evenodd" />
                </svg>
                Add Task
              </button>
              <button
                onClick={() => openEditModal(selectedProject)}
                className="p-2 rounded-xl text-slate-400 hover:text-primary hover:bg-primary/10 transition-colors"
                title="Edit Project"
                aria-label="Edit Project"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                  <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
                </svg>
              </button>
              <button
                onClick={() => setDeleteTarget(selectedProject)}
                className="p-2 rounded-xl text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                title="Delete Project"
                aria-label="Delete Project"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" />
                </svg>
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-slate-400 uppercase tracking-widest">Progress</span>
              <span className="text-slate-600 dark:text-slate-300">
                {stats.completed} of {stats.total} {stats.total === 1 ? 'task' : 'tasks'} · {stats.progress}%
              </span>
            </div>
            <div className="h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{ width: `${stats.progress}%`, backgroundColor: selectedProject.color }}
              />
            </div>
          </div>
        </div>

        {/* Milestones */}
        <div className="bg-white dark:bg-slate-900 rounded-[2rem] border border-slate-100 dark:border-slate-800 shadow-sm p-6 md:p-8 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-black text-slate-800 dark:text-slate-100 uppercase tracking-wider text-sm flex items-center gap-2">
              <span className="w-2 h-5 rounded-full" style={{ backgroundColor: selectedProject.color }} />
              Milestones
            </h3>
            <span className="text-xs font-bold text-slate-400">
              {completedMilestones}/{milestones.length} done
            </span>
          </div>

          {milestones.length === 0 ? (
            <p className="text-sm text-slate-400 italic">No milestones yet. Break the project into clear sub-goals.</p>
          ) : (
            <div className="space-y-2">
              {milestones.map((milestone) => (
                editingMilestoneId === milestone.id ? (
                  <form
                    key={milestone.id}
                    onSubmit={(e) => handleSaveMilestone(e, milestone.id)}
                    className="flex flex-col sm:flex-row sm:items-center gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-primary/50"
                  >
                    <input
                      type="text"
                      value={editMilestoneTitle}
                      onChange={(e) => setEditMilestoneTitle(e.target.value)}
                      maxLength={200}
                      autoFocus
                      required
                      className="flex-1 min-w-0 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                      aria-label="Milestone title"
                    />
                    <input
                      type="date"
                      value={editMilestoneDate}
                      onChange={(e) => setEditMilestoneDate(e.target.value)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm outline-none focus:border-primary"
                      aria-label="Milestone due date"
                    />
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="submit"
                        disabled={savingMilestone || !editMilestoneTitle.trim()}
                        className="px-3 py-1.5 rounded-lg text-xs font-bold bg-primary text-white disabled:opacity-50"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={cancelEditMilestone}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <div
                    key={milestone.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800 group"
                  >
                    <button
                      type="button"
                      onClick={() => onUpdateMilestone(selectedProject.id, milestone.id, { completed: !milestone.completed })}
                      className={`h-5 w-5 rounded-md border-2 flex items-center justify-center flex-shrink-0 transition-all ${
                        milestone.completed
                          ? 'bg-emerald-500 border-emerald-500 text-white'
                          : 'border-slate-300 dark:border-slate-600'
                      }`}
                      aria-label={milestone.completed ? `Mark ${milestone.title} incomplete` : `Mark ${milestone.title} complete`}
                      aria-pressed={milestone.completed}
                    >
                      {milestone.completed && (
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3" viewBox="0 0 20 20" fill="currentColor">
                          <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                        </svg>
                      )}
                    </button>
                    <div className="flex-1 min-w-0">
                      <span className={`block text-sm font-medium break-words ${milestone.completed ? 'line-through text-slate-400' : 'text-slate-700 dark:text-slate-200'}`}>
                        {milestone.title}
                      </span>
                      {milestone.dueDate && (
                        <span className="block text-[11px] text-slate-400">Due {formatDateLabel(milestone.dueDate)}</span>
                      )}
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => startEditMilestone(milestone)}
                        className="p-1.5 text-slate-400 hover:text-primary hover:bg-primary/10 rounded-lg transition-colors"
                        title="Edit milestone"
                        aria-label={`Edit ${milestone.title}`}
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                          <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveMilestone(selectedProject.id, milestone.id)}
                        className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors"
                        title="Delete milestone"
                        aria-label={`Delete ${milestone.title}`}
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                          <path fillRule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" />
                        </svg>
                      </button>
                    </div>
                  </div>
                )
              ))}
            </div>
          )}

          <form onSubmit={handleAddMilestone} className="flex flex-col sm:flex-row gap-2 pt-1">
            <input
              type="text"
              value={newMilestoneTitle}
              onChange={(e) => setNewMilestoneTitle(e.target.value)}
              maxLength={200}
              placeholder="Add a milestone…"
              className="flex-1 min-w-0 bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-primary focus:ring-0 rounded-xl px-4 py-2 text-sm outline-none transition-all"
              onFocus={scrollInputIntoView}
            />
            <input
              type="date"
              value={newMilestoneDate}
              onChange={(e) => setNewMilestoneDate(e.target.value)}
              className="bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-primary focus:ring-0 rounded-xl px-3 py-2 text-sm outline-none transition-all"
              aria-label="Milestone due date"
            />
            <button
              type="submit"
              disabled={addingMilestone || !newMilestoneTitle.trim()}
              className="px-4 py-2 rounded-xl bg-primary hover:bg-indigo-700 text-white text-xs font-bold disabled:opacity-50 disabled:cursor-not-allowed transition-all"
            >
              {addingMilestone ? 'Adding…' : 'Add'}
            </button>
          </form>
        </div>

        {/* Project tasks grouped by date */}
        <div className="space-y-5">
          <div className="flex items-center justify-between px-1">
            <h3 className="font-black text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
              <span className="w-2 h-6 rounded-full" style={{ backgroundColor: selectedProject.color }} />
              Tasks
            </h3>
            <span className="text-xs font-bold text-slate-400">{selectedTasksByDate.reduce((sum, [, list]) => sum + list.length, 0)} total</span>
          </div>

          {selectedTasksByDate.length === 0 ? (
            <div className="bg-slate-50 dark:bg-slate-900/50 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-3xl p-10 text-center">
              <p className="text-slate-400 font-medium">No tasks in this project yet.</p>
              <button
                onClick={() => onAddTaskToProject(selectedProject.id)}
                className="mt-3 text-sm font-bold text-primary hover:underline"
              >
                Add the first task
              </button>
            </div>
          ) : (
            selectedTasksByDate.map(([date, dateTasks]) => (
              <div key={date} className="space-y-3">
                <div className="flex items-center gap-2 px-1">
                  <h4 className="text-sm font-bold text-slate-700 dark:text-slate-200">{formatDateLabel(date)}</h4>
                  <span className="text-[10px] bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 px-2 py-0.5 rounded-full font-bold">
                    {dateTasks.length}
                  </span>
                </div>
                <div className="space-y-4">
                  {dateTasks.map((task) => (
                    <TaskItem
                      key={task.id}
                      task={task}
                      allTasks={tasks}
                      projects={projects}
                      onUpdateTask={onUpdateTask}
                      onDeleteTask={onDeleteTask}
                      onEditTask={onEditTask}
                      onViewTask={onViewTask}
                      onAddSubtask={onAddSubtask}
                      onCarryOver={onCarryOver}
                      onExtendSeries={onExtendSeries}
                      onReparent={onReparent}
                      level={0}
                      draggedTaskId={draggedTaskId}
                      onDragStart={setDraggedTaskId}
                      onDragEnd={() => setDraggedTaskId(null)}
                      categories={categories}
                    />
                  ))}
                </div>
              </div>
            ))
          )}
        </div>

        {isProjectModalOpen && (
          <ProjectModal
            project={editingProject}
            onClose={() => { setIsProjectModalOpen(false); setEditingProject(undefined); }}
            onSave={handleSaveProject}
          />
        )}

        {deleteTarget && (
          <ConfirmationModal
            title={`Delete "${deleteTarget.name}"?`}
            message="Tasks in this project will be kept but unlinked from it."
            confirmText="Delete Project"
            variant="danger"
            onConfirm={confirmDeleteProject}
            onCancel={() => setDeleteTarget(null)}
          />
        )}
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl md:text-3xl font-black tracking-tight">Projects</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Organize work into projects, track milestones, and see progress across days.
          </p>
        </div>
        <button
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary hover:bg-indigo-700 text-white text-sm font-bold shadow-lg shadow-primary/20 transition-all active:scale-95 self-start sm:self-auto"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
            <path fillRule="evenodd" d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" clipRule="evenodd" />
          </svg>
          New Project
        </button>
      </div>

      {isLoading && projects.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-44 rounded-3xl bg-slate-100 dark:bg-slate-800/60 animate-pulse" />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-[2rem] border border-slate-100 dark:border-slate-800 p-10 text-center">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-primary/10 text-primary flex items-center justify-center mb-4">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8" viewBox="0 0 20 20" fill="currentColor">
              <path d="M2 6a2 2 0 012-2h5l2 2h5a2 2 0 012 2v6a2 2 0 01-2 2H4a2 2 0 01-2-2V6z" />
            </svg>
          </div>
          <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">No projects yet</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
            Group related tasks under a project, add milestones, and watch progress add up.
          </p>
          <button
            onClick={openCreateModal}
            className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary hover:bg-indigo-700 text-white text-sm font-bold shadow-lg shadow-primary/20 transition-all active:scale-95"
          >
            Create your first project
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {projects.map((project) => {
            const stats = statsByProject.get(project.id) ?? { total: 0, completed: 0, progress: 0 };
            const milestones = project.milestones || [];
            const completedMilestones = milestones.filter((m) => m.completed).length;
            return (
              <div
                key={project.id}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedProjectId(project.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedProjectId(project.id);
                  }
                }}
                className="group relative bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 hover:border-primary/40 shadow-sm hover:shadow-md transition-all p-5 cursor-pointer overflow-hidden"
              >
                <div className="absolute inset-x-0 top-0 h-1" style={{ backgroundColor: project.color }} />
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: project.color }} />
                    <h3 className="font-bold text-slate-800 dark:text-slate-100 truncate group-hover:text-primary transition-colors">
                      {project.name}
                    </h3>
                  </div>
                  <StatusBadge status={project.status} />
                </div>

                {project.description && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 line-clamp-2">{project.description}</p>
                )}

                <div className="mt-4 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className="text-slate-400">{stats.completed}/{stats.total} tasks</span>
                    <span className="text-slate-600 dark:text-slate-300">{stats.progress}%</span>
                  </div>
                  <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${stats.progress}%`, backgroundColor: project.color }}
                    />
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    {project.targetDate && <span>Target {formatDateLabel(project.targetDate)}</span>}
                    {milestones.length > 0 && <span>{completedMilestones}/{milestones.length} milestones</span>}
                  </div>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); openEditModal(project); }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-primary hover:bg-primary/10 transition-colors"
                      title="Edit Project"
                      aria-label={`Edit ${project.name}`}
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                        <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); setDeleteTarget(project); }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                      title="Delete Project"
                      aria-label={`Delete ${project.name}`}
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                        <path fillRule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" />
                      </svg>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {isProjectModalOpen && (
        <ProjectModal
          project={editingProject}
          onClose={() => { setIsProjectModalOpen(false); setEditingProject(undefined); }}
          onSave={handleSaveProject}
        />
      )}

      {deleteTarget && (
        <ConfirmationModal
          title={`Delete "${deleteTarget.name}"?`}
          message="Tasks in this project will be kept but unlinked from it."
          confirmText="Delete Project"
          variant="danger"
          onConfirm={confirmDeleteProject}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
};

export default ProjectsPage;
