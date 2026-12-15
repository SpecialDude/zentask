
import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { Task, TaskStatus, TaskPriority, TaskCategory, Project } from '../../types';
import { TaskItem } from '../tasks';

interface ListViewProps {
  tasks: Task[];
  allTasks: Task[];
  categories: TaskCategory[];
  projects?: Project[];
  onUpdateTask: (id: string, updates: Partial<Task>) => void;
  onDeleteTask: (id: string) => void;
  onEditTask: (t: Task) => void;
  onViewTask: (t: Task) => void;
  onAddSubtask: (parentId: string) => void;
  onCarryOver: (id: string, newDate: string) => void;
  onExtendSeries: (t: Task) => void;
  onReparent?: (taskId: string, newParentId: string | null) => void;
  jiraMappings?: Map<string, string>; // taskId → jiraIssueKey
}

type SortMode = 'SMART' | 'PRIORITY' | 'TIME' | 'STATUS';

const ListView: React.FC<ListViewProps> = ({
  tasks, allTasks, categories, projects, onUpdateTask, onDeleteTask, onEditTask, onViewTask, onAddSubtask, onCarryOver, onExtendSeries, onReparent, jiraMappings
}) => {
  const [sortMode, setSortMode] = useState<SortMode>('SMART');
  const [hideCompleted, setHideCompleted] = useState(false);
  const [isGrouped, setIsGrouped] = useState(false);
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [isRootDropZoneActive, setIsRootDropZoneActive] = useState(false);
  const projectFilterActive = projectFilter !== 'all' && (!projects || projects.some(p => p.id === projectFilter));

  const scrollIntervalRef = useRef<number | null>(null);

  // Auto-scroll when dragging near edges
  const handleDragOver = useCallback((e: React.DragEvent) => {
    if (!draggedTaskId) return;

    const scrollContainer = document.querySelector('.custom-scrollbar') as HTMLElement;
    if (!scrollContainer) return;

    const rect = scrollContainer.getBoundingClientRect();
    const scrollSpeed = 10;
    const edgeThreshold = 80;

    // Clear any existing scroll interval
    if (scrollIntervalRef.current) {
      clearInterval(scrollIntervalRef.current);
      scrollIntervalRef.current = null;
    }

    // Scroll up if near top
    if (e.clientY < rect.top + edgeThreshold) {
      scrollIntervalRef.current = window.setInterval(() => {
        scrollContainer.scrollTop -= scrollSpeed;
      }, 16);
    }
    // Scroll down if near bottom
    else if (e.clientY > rect.bottom - edgeThreshold) {
      scrollIntervalRef.current = window.setInterval(() => {
        scrollContainer.scrollTop += scrollSpeed;
      }, 16);
    }
  }, [draggedTaskId]);

  // Cleanup scroll interval on drag end
  useEffect(() => {
    if (!draggedTaskId && scrollIntervalRef.current) {
      clearInterval(scrollIntervalRef.current);
      scrollIntervalRef.current = null;
    }
    return () => {
      if (scrollIntervalRef.current) {
        clearInterval(scrollIntervalRef.current);
      }
    };
  }, [draggedTaskId]);

  // Check if a task hierarchy is fully completed
  const isFullyCompleted = (task: Task): boolean => {
    if (task.status !== TaskStatus.COMPLETED) return false;
    const subtasks = allTasks.filter(t => t.parentId === task.id && t.date === task.date);
    return subtasks.every(st => isFullyCompleted(st));
  };

  // Priority weight for sorting (higher = more important)
  const getPriorityWeight = (priority?: TaskPriority): number => {
    switch (priority) {
      case TaskPriority.URGENT: return 4;
      case TaskPriority.HIGH: return 3;
      case TaskPriority.MEDIUM: return 2;
      case TaskPriority.LOW: return 1;
      default: return 0;
    }
  };

  // Status weight for sorting (lower = appears first)
  const getStatusWeight = (status: TaskStatus): number => {
    switch (status) {
      case TaskStatus.IN_PROGRESS: return 0;
      case TaskStatus.TODO: return 1;
      case TaskStatus.COMPLETED: return 2;
      case TaskStatus.CANCELLED: return 3;
      default: return 4;
    }
  };

  // Sort function based on selected mode
  const sortTasks = (a: Task, b: Task): number => {
    const aHasTime = !!a.startTime;
    const bHasTime = !!b.startTime;

    switch (sortMode) {
      case 'PRIORITY':
        const priorityDiff = getPriorityWeight(b.priority) - getPriorityWeight(a.priority);
        if (priorityDiff !== 0) return priorityDiff;
        if (aHasTime !== bHasTime) return aHasTime ? -1 : 1;
        return (a.startTime || '99:99').localeCompare(b.startTime || '99:99');

      case 'TIME':
        if (aHasTime !== bHasTime) return aHasTime ? -1 : 1;
        return (a.startTime || '99:99').localeCompare(b.startTime || '99:99');

      case 'STATUS':
        const statusDiff = getStatusWeight(a.status) - getStatusWeight(b.status);
        if (statusDiff !== 0) return statusDiff;
        if (aHasTime !== bHasTime) return aHasTime ? -1 : 1;
        return (a.startTime || '99:99').localeCompare(b.startTime || '99:99');

      case 'SMART':
      default:
        const smartStatusDiff = getStatusWeight(a.status) - getStatusWeight(b.status);
        if (smartStatusDiff !== 0) return smartStatusDiff;
        const smartPriorityDiff = getPriorityWeight(b.priority) - getPriorityWeight(a.priority);
        if (smartPriorityDiff !== 0) return smartPriorityDiff;
        if (aHasTime !== bHasTime) return aHasTime ? -1 : 1;
        if (a.startTime !== b.startTime) return (a.startTime || '99:99').localeCompare(b.startTime || '99:99');
        return a.createdAt - b.createdAt;
    }
  };

  // Filter and sort root tasks
  const sortedRootTasks = useMemo(() => {
    let rootTasks = tasks.filter(t => t.parentId === null);
    if (projectFilterActive) {
      rootTasks = rootTasks.filter(t => t.projectId === projectFilter);
    }
    if (hideCompleted) {
      rootTasks = rootTasks.filter(t => !isFullyCompleted(t));
    }
    return rootTasks.sort(sortTasks);
  }, [tasks, allTasks, sortMode, hideCompleted, projectFilter, projectFilterActive]);

  const groupedTasks = useMemo(() => {
    if (!isGrouped) return null;
    const map = new Map<string | null, Task[]>();
    sortedRootTasks.forEach(task => {
      const key = task.categoryId || null;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(task);
    });
    return map;
  }, [sortedRootTasks, isGrouped]);

  const sortOptions: { value: SortMode; label: string; icon: string }[] = [
    { value: 'SMART', label: 'Smart', icon: '✨' },
    { value: 'PRIORITY', label: 'Priority', icon: '🔥' },
    { value: 'TIME', label: 'Time', icon: '🕐' },
    { value: 'STATUS', label: 'Status', icon: '📊' },
  ];

  // Root drop zone handlers - for unparenting tasks
  const handleRootDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (draggedTaskId) {
      const draggedTask = allTasks.find(t => t.id === draggedTaskId);
      if (draggedTask?.parentId) {
        setIsRootDropZoneActive(true);
        e.dataTransfer.dropEffect = 'move';
      }
    }
  };

  const handleRootDragLeave = () => {
    setIsRootDropZoneActive(false);
  };

  const handleRootDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsRootDropZoneActive(false);
    const droppedTaskId = e.dataTransfer.getData('taskId');
    if (droppedTaskId && onReparent) {
      onReparent(droppedTaskId, null);
    }
    setDraggedTaskId(null);
  };

  if (sortedRootTasks.length === 0 && !hideCompleted && !projectFilterActive) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-slate-400">
        <div className="text-6xl mb-4">🎨</div>
        <p className="text-lg font-medium text-slate-500 dark:text-slate-400">A blank canvas.</p>
        <p className="text-sm text-slate-400 dark:text-slate-500">What will you make of this day?</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 max-w-4xl mx-auto" onDragOver={handleDragOver}>
      {/* Sort & Filter Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6 px-1">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-widest text-slate-400">Sort:</span>
          <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
            {sortOptions.map(opt => (
              <button
                key={opt.value}
                onClick={() => setSortMode(opt.value)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${sortMode === opt.value
                  ? 'bg-white dark:bg-slate-700 text-primary shadow-sm'
                  : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                  }`}
              >
                <span>{opt.icon}</span>
                <span className="hidden sm:inline">{opt.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {projects && projects.length > 0 && (
            <select
              value={projectFilter}
              onChange={e => setProjectFilter(e.target.value)}
              aria-label="Filter by project"
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all outline-none max-w-[160px] ${projectFilterActive
                ? 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                }`}
            >
              <option value="all">All Projects</option>
              {projects.map(project => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
          )}
          <button
            onClick={() => setIsGrouped(!isGrouped)}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${isGrouped
              ? 'bg-primary/10 text-primary'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
              }`}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 002-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
            </svg>
            <span>{isGrouped ? 'Grouped by Category' : 'Group by Category'}</span>
          </button>

          <button
            onClick={() => setHideCompleted(!hideCompleted)}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${hideCompleted
              ? 'bg-green-100 dark:bg-green-900/30 text-green-600'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
              }`}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              {hideCompleted ? (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              )}
            </svg>
            <span className="hidden sm:inline">{hideCompleted ? 'Show Completed' : 'Hide Completed'}</span>
          </button>
        </div>
      </div>

      {/* Root Drop Zone - visible when dragging a subtask */}
      {draggedTaskId && (
        <div
          onDragOver={handleRootDragOver}
          onDragLeave={handleRootDragLeave}
          onDrop={handleRootDrop}
          className={`border-2 border-dashed rounded-xl p-4 text-center text-sm font-medium transition-all ${isRootDropZoneActive
            ? 'border-primary bg-primary/10 text-primary'
            : 'border-slate-300 dark:border-slate-600 text-slate-400'
            }`}
        >
          Drop here to make root task
        </div>
      )}

      {sortedRootTasks.length === 0 && hideCompleted && !projectFilterActive ? (
        <div className="flex flex-col items-center justify-center py-16 text-slate-400">
          <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 mb-3 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <p className="text-lg font-medium text-green-600">All tasks completed!</p>
          <button
            onClick={() => setHideCompleted(false)}
            className="text-sm text-primary hover:underline mt-2"
          >
            Show completed tasks
          </button>
        </div>
      ) : sortedRootTasks.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-slate-400">
          <p className="text-lg font-medium text-slate-500 dark:text-slate-400">No tasks match this filter.</p>
          <button
            onClick={() => setProjectFilter('all')}
            className="text-sm text-primary hover:underline mt-2"
          >
            Show all projects
          </button>
        </div>
      ) : isGrouped && groupedTasks ? (
        Array.from(groupedTasks.entries()).map(([catId, groupTasks]) => {
          const cat = categories.find(c => c.id === catId);
          return (
            <div key={catId || 'uncategorized'} className="mb-8">
              <div className="flex items-center gap-2 mb-3 px-2">
                {cat ? (
                  <>
                    <div className="w-3.5 h-3.5 rounded-full" style={{ backgroundColor: cat.color }}></div>
                    <h3 className="font-bold text-slate-800 dark:text-slate-100">{cat.name}</h3>
                  </>
                ) : (
                  <>
                    <div className="w-3.5 h-3.5 rounded-full bg-slate-300 dark:bg-slate-600"></div>
                    <h3 className="font-bold text-slate-500">Uncategorized</h3>
                  </>
                )}
                <span className="text-xs bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 px-2 py-0.5 rounded-full">{groupTasks.length}</span>
              </div>
              <div className="space-y-4">
                {groupTasks.map(task => (
                  <TaskItem
                    key={task.id}
                    task={task}
                    allTasks={allTasks}
                    onUpdateTask={onUpdateTask}
                    onDeleteTask={onDeleteTask}
                    onEditTask={onEditTask}
                    onViewTask={onViewTask}
                    onAddSubtask={onAddSubtask}
                    onCarryOver={onCarryOver}
                    onExtendSeries={onExtendSeries}
                    onReparent={onReparent}
                    jiraIssueKey={jiraMappings?.get(task.id)}
                    level={0}
                    draggedTaskId={draggedTaskId}
                    onDragStart={setDraggedTaskId}
                    onDragEnd={() => setDraggedTaskId(null)}
                    categories={categories}
                    projects={projects}
                  />
                ))}
              </div>
            </div>
          );
        })
      ) : (
        sortedRootTasks.map(task => (
          <TaskItem
            key={task.id}
            task={task}
            allTasks={allTasks}
            onUpdateTask={onUpdateTask}
            onDeleteTask={onDeleteTask}
            onEditTask={onEditTask}
            onViewTask={onViewTask}
            onAddSubtask={onAddSubtask}
            onCarryOver={onCarryOver}
            onExtendSeries={onExtendSeries}
            onReparent={onReparent}
            jiraIssueKey={jiraMappings?.get(task.id)}
            level={0}
            draggedTaskId={draggedTaskId}
            onDragStart={setDraggedTaskId}
            onDragEnd={() => setDraggedTaskId(null)}
            categories={categories}
            projects={projects}
          />
        ))
      )}
    </div>
  );
};

export default ListView;
