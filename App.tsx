import React, { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { Task, TaskStatus, QuickList } from './types';
import { getTodayStr } from './utils';

// Custom hooks
import { useTheme, useAuth, useViewNavigation, useProjects, useTasks, useQuickLists, useJira, useTaskSuggestions, useCategories, useCircles } from './hooks';

// Layout components
import { Sidebar, Header, BottomNav } from './components/layout';

// View components
import { 
  ListView, 
  KanbanBoard, 
  Dashboard, 
  AdminFeedbackView, 
  AdminAnalyticsView, 
  IntegrationsView,
  PrivacyPolicyView,
  TermsOfServiceView,
  SummitView,
  CirclesView
} from './components/views';

// Task components
import { TaskModal, TaskDetailModal, TaskReviewModal, ExtendRecurringModal } from './components/tasks';

// Project components
import { ProjectsPage } from './components/projects';

// Other components
import AIModal from './components/AIModal';
import TaskSuggestionsWidget from './components/TaskSuggestionsWidget';
import Settings from './components/Settings';
import DayClearedCelebration from './components/DayClearedCelebration';
import { QuickListsPage, QuickListEditorModal, QuickListDocumentEditor } from './components/quickLists';
import { LandingPage } from './components/landing';
import Auth from './components/Auth';
import ResetPassword from './components/ResetPassword';
import LoadingSpinner from './components/LoadingSpinner';
import ErrorBoundary from './components/ErrorBoundary';
import InstallPrompt from './components/InstallPrompt';
import DailyReminderPrompt from './components/DailyReminderPrompt';
import DeleteConfirmationModals from './components/DeleteConfirmationModals';
import MobileFAB from './components/MobileFAB';
import { useToast } from './components/Toast';
import OAuthConsent from './components/OAuthConsent';
import { startEngagementTelemetry } from './services/engagementService';

// /join/<code> and /invite/<token> deep links survive the auth detour. The URL
// is scrubbed on mount, and email confirmation / Google sign-in come back as a
// full page load (often in a new tab), so the pending link lives in localStorage
// until CirclesSection consumes it.
const DEEP_LINK_KEY = 'zentask.pendingDeepLink';
const DEEP_LINK_TTL_MS = 7 * 24 * 60 * 60 * 1000;

type PendingDeepLink = { kind: 'join' | 'invite'; value: string; savedAt: number };

const savePendingDeepLink = (link: PendingDeepLink) => {
  try {
    localStorage.setItem(DEEP_LINK_KEY, JSON.stringify(link));
  } catch {
    // Storage can be unavailable (private mode); the in-memory copy still works.
  }
};

const clearPendingDeepLink = () => {
  try {
    localStorage.removeItem(DEEP_LINK_KEY);
  } catch {
    // Nothing to clear if storage is unavailable.
  }
};

const readPendingDeepLink = (): PendingDeepLink | null => {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(DEEP_LINK_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as PendingDeepLink;
    if (parsed.kind !== 'join' && parsed.kind !== 'invite') throw new Error('bad kind');
    if (!parsed.value || Date.now() - parsed.savedAt > DEEP_LINK_TTL_MS) {
      clearPendingDeepLink();
      return null;
    }
    return parsed;
  } catch {
    clearPendingDeepLink();
    return null;
  }
};

const capturePendingDeepLink = (): PendingDeepLink | null => {
  const path = window.location.pathname;
  const invite = path.match(/^\/invite\/([^/]+)\/?$/);
  const join = path.match(/^\/join\/([^/]+)\/?$/);
  if (invite) {
    const link = { kind: 'invite' as const, value: decodeURIComponent(invite[1]), savedAt: Date.now() };
    savePendingDeepLink(link);
    return link;
  }
  if (join) {
    const link = { kind: 'join' as const, value: decodeURIComponent(join[1]), savedAt: Date.now() };
    savePendingDeepLink(link);
    return link;
  }
  return readPendingDeepLink();
};

const App: React.FC = () => {
  const { showToast } = useToast();

  // Core hooks
  const { session, userName, setUserName, timeZone, isLoading, isAdmin, isRecovery } = useAuth();
  const { isDarkMode, setIsDarkMode } = useTheme();
  const { viewType, setViewType } = useViewNavigation();

  // Routing state based on URL
  const [currentRoute, setCurrentRoute] = useState(() => {
    const path = window.location.pathname;
    if (path === '/privacy') return 'privacy';
    if (path === '/terms') return 'terms';
    if (path === '/login') return 'login';
    if (path === '/reset-password') return 'reset-password';
    if (path === '/home') return 'home';
    if (path === '/oauth-consent') return 'oauth-consent';
    return 'app'; // Default to app (dashboard)
  });

  // OAuth redirects land on /?signed_in=1 or /?auth_error=<reason>.
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const signedIn = params.get('signed_in');
    const errorCode = params.get('auth_error');
    if (!signedIn && !errorCode) return;

    params.delete('signed_in');
    params.delete('auth_error');
    const query = params.toString();
    const url = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`;

    if (errorCode) {
      setAuthError(
        errorCode === 'google'
          ? 'Google sign-in could not be completed. Please try again.'
          : 'That sign-in link is invalid or has expired. Please try again.',
      );
      window.history.replaceState({}, '', '/login');
      setCurrentRoute('login');
    } else {
      window.history.replaceState({}, '', url);
    }
  }, []);

  // Relay displayed/clicked telemetry the service worker posts to this page.
  useEffect(() => startEngagementTelemetry(), []);

  // UI state
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayStr());
  const dateTouchedRef = useRef(false);
  const autoTodayRef = useRef(selectedDate);
  const selectDate = useCallback((date: string) => {
    dateTouchedRef.current = true;
    setSelectedDate(date);
  }, []);

  // Once the account timezone resolves, shift the default day to the user's
  // local today unless they already navigated somewhere.
  useEffect(() => {
    if (!session || dateTouchedRef.current) return;
    const today = getTodayStr(timeZone);
    if (today !== autoTodayRef.current) {
      autoTodayRef.current = today;
      setSelectedDate(today);
    }
  }, [session, timeZone]);
  const [settingsSection, setSettingsSection] = useState<'account' | 'privacy' | 'circles'>('account');
  const [selectedCircleId, setSelectedCircleId] = useState<string | null>(null);
  // /join/<code> and /invite/<token> links: captured before the URL is reset,
  // then handed to Settings → Circles once a session exists.
  const [pendingDeepLink, setPendingDeepLink] = useState<PendingDeepLink | null>(capturePendingDeepLink);
  const circleJoinCode = pendingDeepLink?.kind === 'join' ? pendingDeepLink.value : null;
  const circleInviteToken = pendingDeepLink?.kind === 'invite' ? pendingDeepLink.value : null;
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isAIModalOpen, setIsAIModalOpen] = useState(false);
  const [aiInitialMode, setAiInitialMode] = useState<'text' | 'voice'>('text');
  const [editingTask, setEditingTask] = useState<Task | undefined>(undefined);
  const [parentForSubtask, setParentForSubtask] = useState<string | null>(null);
  const [prefilledData, setPrefilledData] = useState<Partial<Task> | undefined>(undefined);
  const [deleteConfig, setDeleteConfig] = useState<{ id: string; title: string } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{ id: string; title: string; deleteType: 'one' | 'all' | 'following' } | null>(null);
  const [viewingTask, setViewingTask] = useState<Task | null>(null);
  const [extendingTask, setExtendingTask] = useState<Task | null>(null);
  const [isFabOpen, setIsFabOpen] = useState(false);
  const [isFabVisible, setIsFabVisible] = useState(true);
  const lastScrollY = useRef(0);
  const [reviewingTask, setReviewingTask] = useState<Task | null>(null);

  // Quick Lists UI state
  const [editingList, setEditingList] = useState<QuickList | undefined>(undefined);
  const [isListModalOpen, setIsListModalOpen] = useState(false);

  // Projects
  const {
    projects,
    isLoading: isProjectsLoading,
    createProject,
    ensureProject,
    updateProject,
    removeProject,
    addMilestone,
    updateMilestone,
    removeMilestone,
  } = useProjects({
    userId: session?.user?.id,
    showToast,
  });

  // Task operations via hook
  const {
    tasks,
    isLoading: isTasksLoading,
    addTask,
    updateTask,
    deleteTask,
    carryOverTask,
    extendRecurringSeries,
    endRecurringSeries,
    applyAIOperations,
    reparentTask,
    refetchTasks,
    celebration,
    clearCelebration
  } = useTasks({
    userId: session?.user?.id,
    showToast,
    ensureProject,
    onTaskCompleted: (task) => setReviewingTask(task)
  });

  // Quick Lists operations via hook
  const { quickLists, saveList, createNewList, deleteList, toggleListPin } = useQuickLists({
    userId: session?.user?.id,
    showToast
  });

  // Jira integration
  const jira = useJira({
    userId: session?.user?.id,
    onTaskUpdate: updateTask,
    showToast
  });

  // Task suggestions
  const { availableSuggestions, buildTaskFromSuggestion, dismissSuggestion } = useTaskSuggestions({
    tasks,
    selectedDate,
  });

  // Categories
  const { categories, addCategory, updateCategory, removeCategory } = useCategories({
    userId: session?.user?.id,
    showToast
  });

  // Circles (the 5th nav tab only appears once you belong to one)
  const { circles, refresh: refreshCircles } = useCircles(!!session);

  // Keep a valid selection as the circle list changes (leave, archive).
  useEffect(() => {
    setSelectedCircleId((current) => {
      if (circles.length === 0) return null;
      if (current && circles.some((circle) => circle.id === current)) return current;
      return circles[0].id;
    });
  }, [circles]);

  const handleOpenCircle = useCallback((circleId: string) => {
    setSelectedCircleId(circleId || null);
    setViewType('CIRCLES');
  }, [setViewType]);

  const handleDeepLinkHandled = useCallback(() => {
    setPendingDeepLink(null);
    clearPendingDeepLink();
  }, []);

  // Drop the /join and /invite paths from the URL after capturing them so a
  // refresh does not replay the invite.
  useEffect(() => {
    if (/^\/(join|invite)\//.test(window.location.pathname)) {
      window.history.replaceState({}, '', '/');
    }
  }, []);

  // Once signed in, deep links open Settings → Circles with the code/token.
  useEffect(() => {
    if (!session) return;
    if (!circleJoinCode && !circleInviteToken) return;
    setSettingsSection('circles');
    setViewType('SETTINGS');
  }, [session, circleJoinCode, circleInviteToken, setViewType]);

  const jiraMappings = useMemo(() => {
    const map = new Map<string, string>();
    jira.mappings.forEach(m => map.set(m.task_id, m.jira_issue_key));
    return map;
  }, [jira.mappings]);

  // Computed values
  const filteredTasks = useMemo(() => tasks.filter(t => t.date === selectedDate), [tasks, selectedDate]);

  // FAB scroll visibility handler
  const handleContentScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    const currentScrollY = e.currentTarget.scrollTop;
    const scrollDiff = currentScrollY - lastScrollY.current;
    if (Math.abs(scrollDiff) > 10) {
      setIsFabVisible(scrollDiff <= 0 || currentScrollY <= 100);
      lastScrollY.current = currentScrollY;
    }
  }, []);

  // Konami code easter egg: ↑↑↓↓←→←→BA toggles rainbow mode for the session
  useEffect(() => {
    const sequence = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
    let progress = 0;
    const handler = (e: KeyboardEvent) => {
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      progress = key === sequence[progress] ? progress + 1 : (key === sequence[0] ? 1 : 0);
      if (progress === sequence.length) {
        progress = 0;
        document.documentElement.classList.toggle('konami');
        showToast('🌈 Rainbow mode toggled!', 'info');
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [showToast]);

  // Modal handlers
  const handleOpenModal = (task?: Task, parentId: string | null = null) => {
    setEditingTask(task);
    setParentForSubtask(parentId);
    setPrefilledData(undefined);
    setIsModalOpen(true);
  };

  const handleSaveTask = async (data: Partial<Task>) => {
    if (editingTask) {
      await updateTask(editingTask.id, data);
    } else {
      await addTask({ ...data, parentId: parentForSubtask, date: selectedDate, status: TaskStatus.TODO, completion: 0 } as any, () => { });
    }
    setIsModalOpen(false);
    setPrefilledData(undefined);
  };

  const handleAddTaskToProject = (projectId: string) => {
    setEditingTask(undefined);
    setParentForSubtask(null);
    setPrefilledData({ projectId });
    setIsModalOpen(true);
  };

  const handleDeleteProject = async (id: string): Promise<boolean> => {
    const ok = await removeProject(id);
    if (ok) await refetchTasks();
    return ok;
  };

  const handleCreateProjectInline = (name: string) => {
    const cleaned = name.trim();
    const existing = projects.find(p => p.name.toLowerCase() === cleaned.toLowerCase());
    if (existing) return Promise.resolve(existing);
    return createProject({ name: cleaned });
  };

  const handleDeleteTask = async (id: string, deleteType: 'one' | 'all' | 'following' = 'one', confirmed = false) => {
    const task = tasks.find(t => t.id === id);
    if (!task) return;

    if (task.isRecurring && !confirmed) {
      setDeleteConfig({ id, title: task.title });
      return;
    }
    if (!confirmed) {
      setPendingDelete({ id, title: task.title, deleteType });
      return;
    }
    await deleteTask(id, deleteType, true);
    setDeleteConfig(null);
    setPendingDelete(null);
  };

  const handleCreateNewList = async (type: 'checkbox' | 'bullet' | 'document' = 'checkbox') => {
    if (type === 'document') {
      setEditingList(undefined);
      setIsListModalOpen(true);
    } else {
      await createNewList(type);
    }
  };

  const onMoveTask = async (listId, itemId, content, date) => {
    if (!content || !date) return false;
    try {
      await addTask({ title: content, description: '', date, status: TaskStatus.TODO, completion: 0 } as any);
      return true;
    } catch (err) {
      console.error('Failed to move item to date:', err);
      return false;
    }
  };

  // Navigation handlers
  const navigateTo = useCallback((route: 'home' | 'login' | 'app' | 'privacy' | 'terms') => {
    const paths = { home: '/home', login: '/login', app: '/', privacy: '/privacy', terms: '/terms' };
    window.history.pushState({}, '', paths[route]);
    setCurrentRoute(route);
    setAuthError(null);
  }, []);

  // Handle browser back/forward
  React.useEffect(() => {
    const handlePopState = () => {
      const path = window.location.pathname;
      if (path === '/privacy') setCurrentRoute('privacy');
      else if (path === '/terms') setCurrentRoute('terms');
      else if (path === '/login') setCurrentRoute('login');
      else if (path === '/reset-password') setCurrentRoute('reset-password');
      else if (path === '/home') setCurrentRoute('home');
      else if (path === '/oauth-consent') setCurrentRoute('oauth-consent');
      else setCurrentRoute('app');
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // A pending circle link is why this visitor is here: show sign-in (the Auth
  // screen links to sign-up) instead of the marketing page, once per link.
  const deepLinkRedirectRef = useRef(false);
  useEffect(() => {
    if (deepLinkRedirectRef.current || isLoading || session || !pendingDeepLink) return;
    if (currentRoute !== 'home') return;
    deepLinkRedirectRef.current = true;
    navigateTo('login');
  }, [isLoading, session, pendingDeepLink, currentRoute, navigateTo]);

  // Handle deep links from push notifications: /?date=YYYY-MM-DD&task=<id>
  // Opens the date and the task detail modal once the task is loaded.
  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const date = params.get('date');
    const taskId = params.get('task');
    if (date) selectDate(date);
    if (taskId) {
      const task = tasks.find(t => t.id === taskId);
      if (task) {
        setViewingTask(task);
        window.history.replaceState({}, '', window.location.pathname);
      }
    } else if (date) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [tasks, selectDate]);

  // Loading state
  if (isLoading) return (
    <div className="flex h-[100dvh] items-center justify-center bg-slate-50 dark:bg-slate-950">
      <LoadingSpinner size="lg" message="Loading..." />
    </div>
  );

  // Route: Static Pages
  if (currentRoute === 'privacy') return <PrivacyPolicyView />;
  if (currentRoute === 'terms') return <TermsOfServiceView />;
  if (currentRoute === 'oauth-consent') return <OAuthConsent />;

  // Route: Reset password (via password recovery email link, or recovery
  // session detected while landing on any other route)
  if (currentRoute === 'reset-password' || isRecovery) {
    return <ResetPassword />;
  }

  // Route: Home/Landing page (always accessible)
  if (currentRoute === 'home') {
    return (
      <LandingPage
        onGetStarted={() => navigateTo(session ? 'app' : 'login')}
        isSignedIn={!!session}
        onGoToApp={() => navigateTo('app')}
        userId={session?.user?.id}
      />
    );
  }

  // Route: Login page
  if (currentRoute === 'login') {
    if (session) {
      // Already signed in, redirect to app
      navigateTo('app');
      return null;
    }
    return <Auth onSuccess={() => navigateTo('app')} initialError={authError} />;
  }

  // Route: App / Dashboard (requires auth)
  if (!session) {
    navigateTo('home'); // Not signed in, go to landing/home
    return null;
  }

  return (
    <div className="flex h-[100dvh] overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Sidebar
        viewType={viewType}
        setViewType={(v) => {
          if (v === 'SETTINGS') setSettingsSection('account');
          setViewType(v);
          setIsSidebarOpen(false);
        }}
        isDarkMode={isDarkMode}
        setIsDarkMode={setIsDarkMode}
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        isAdmin={isAdmin}
        hasCircles={circles.length > 0}
      />

      <main className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
        <Header
          selectedDate={selectedDate}
          setSelectedDate={selectDate}
          timeZone={timeZone}
          onAddTask={() => handleOpenModal()}
          onOpenSidebar={() => setIsSidebarOpen(true)}
          onOpenAI={() => { setAiInitialMode('text'); setIsAIModalOpen(true); }}
          onOpenVoice={() => { setAiInitialMode('voice'); setIsAIModalOpen(true); }}
          onOpenCircles={() => { setSettingsSection('circles'); setViewType('SETTINGS'); }}
          userEmail={session.user.email}
          userName={userName}
          tasks={tasks}
        />

        <div id="app-scroll" onScroll={handleContentScroll} className="flex-1 overflow-y-auto custom-scrollbar p-4 pb-24 md:p-8">
          {viewType === 'DASHBOARD' ? (
            <Dashboard
              tasks={tasks}
              selectedDate={selectedDate}
              userId={session.user.id}
              categories={categories}
              projects={projects}
              onTaskClick={(t) => { selectDate(t.date); setViewType('LIST'); }}
              onGoToDate={(d) => { selectDate(d); setViewType('LIST'); }}
              onExtendSeries={(t) => setExtendingTask(t)}
            />
          ) : viewType === 'LIST' ? (
            <>
              <ListView
                tasks={filteredTasks}
                allTasks={tasks}
                categories={categories}
                projects={projects}
                onUpdateTask={updateTask}
                onDeleteTask={handleDeleteTask}
                onEditTask={(t) => handleOpenModal(t)}
                onViewTask={(t) => setViewingTask(t)}
                onAddSubtask={(parentId) => handleOpenModal(undefined, parentId)}
                onCarryOver={carryOverTask}
                onExtendSeries={(t) => setExtendingTask(t)}
                onReparent={reparentTask}
                jiraMappings={jiraMappings}
              />
              <TaskSuggestionsWidget
                suggestions={availableSuggestions}
                isToday={selectedDate === getTodayStr(timeZone)}
                onApply={(suggestion) => {
                  const prefilled = buildTaskFromSuggestion(suggestion);
                  setEditingTask(undefined);
                  setParentForSubtask(null);
                  setPrefilledData(prefilled);
                  setIsModalOpen(true);
                  dismissSuggestion(suggestion.id);
                }}
                onDismiss={dismissSuggestion}
              />
            </>
          ) : viewType === 'SETTINGS' ? (
            <Settings
              tasks={tasks}
              userEmail={session.user.email || ''}
              userName={userName}
              timeZone={timeZone}
              categories={categories}
              onNameUpdate={setUserName}
              onAddCategory={addCategory}
              onUpdateCategory={updateCategory}
              onRemoveCategory={removeCategory}
              initialSection={settingsSection}
              onOpenCircle={handleOpenCircle}
              onCirclesChanged={refreshCircles}
              initialJoinCode={circleJoinCode ?? undefined}
              initialInviteToken={circleInviteToken ?? undefined}
              onDeepLinkHandled={handleDeepLinkHandled}
            />
          ) : viewType === 'CIRCLES' ? (
            <CirclesView
              circles={circles}
              selectedCircleId={selectedCircleId}
              currentUserId={session.user.id}
              onSelectCircle={(circleId) => setSelectedCircleId(circleId || null)}
              onCirclesChanged={refreshCircles}
              onOpenSettings={() => { setSettingsSection('circles'); setViewType('SETTINGS'); }}
            />
          ) : viewType === 'PROJECTS' ? (
            <ProjectsPage
              projects={projects}
              tasks={tasks}
              categories={categories}
              isLoading={isProjectsLoading}
              onViewTask={(t) => setViewingTask(t)}
              onEditTask={(t) => handleOpenModal(t)}
              onUpdateTask={updateTask}
              onDeleteTask={handleDeleteTask}
              onAddSubtask={(parentId) => handleOpenModal(undefined, parentId)}
              onCarryOver={carryOverTask}
              onExtendSeries={(t) => setExtendingTask(t)}
              onReparent={reparentTask}
              onCreateProject={createProject}
              onUpdateProject={updateProject}
              onDeleteProject={handleDeleteProject}
              onAddMilestone={addMilestone}
              onUpdateMilestone={updateMilestone}
              onRemoveMilestone={removeMilestone}
              onAddTaskToProject={handleAddTaskToProject}
            />
          ) : viewType === 'SUMMIT' ? (
            <SummitView
              onOpenPrivacy={() => { setSettingsSection('privacy'); setViewType('SETTINGS'); }}
            />
          ) : viewType === 'LISTS' ? (
            <QuickListsPage
              lists={quickLists}
              onSave={saveList}
              onDelete={deleteList}
              onTogglePin={toggleListPin}
              onCreateNew={handleCreateNewList}
              onMoveItemToDate={onMoveTask}
              onOpenInModal={(list) => { setEditingList(list); setIsListModalOpen(true); }}
            />
          ) : viewType === 'ADMIN_ANALYTICS' ? (
            <AdminAnalyticsView />
          ) : viewType === 'ADMIN_FEEDBACK' ? (
            <AdminFeedbackView />
          ) : viewType === 'INTEGRATIONS' ? (
            <IntegrationsView showToast={showToast} updateTask={updateTask} refetchTasks={refetchTasks} />
          ) : (
            <KanbanBoard
              tasks={filteredTasks}
              allTasks={tasks}
              categories={categories}
              projects={projects}
              onUpdateTask={updateTask}
              onDeleteTask={handleDeleteTask}
              onEditTask={(t) => handleOpenModal(t)}
              onCarryOver={carryOverTask}
            />
          )}
        </div>

        {/* Mobile FAB */}
        <MobileFAB
          isOpen={isFabOpen}
          isVisible={isFabVisible}
          onToggle={() => setIsFabOpen(!isFabOpen)}
          onAddTask={() => { setIsFabOpen(false); handleOpenModal(); }}
          onOpenAI={() => { setIsFabOpen(false); setIsAIModalOpen(true); }}
        />

        {/* Mobile bottom tab bar */}
        <BottomNav viewType={viewType} setViewType={setViewType} hasCircles={circles.length > 0} />



        {/* Modals */}
        {isModalOpen && (
          <TaskModal
            onClose={() => { setIsModalOpen(false); setPrefilledData(undefined); }}
            onSave={handleSaveTask}
            initialData={editingTask}
            prefilledData={prefilledData}
            isSubtask={!!parentForSubtask}
            categories={categories}
            projects={projects}
            onCreateProject={handleCreateProjectInline}
          />
        )}

        {isAIModalOpen && (
          <AIModal 
            onClose={() => setIsAIModalOpen(false)} 
            onApplyOperations={(operations) => applyAIOperations(operations, selectedDate)} 
            categories={categories}
            initialMode={aiInitialMode}
            date={selectedDate}
            timeZone={timeZone}
            tasks={tasks}
            projects={projects}
          />
        )}

        {viewingTask && (
          <TaskDetailModal
            task={viewingTask}
            allTasks={tasks}
            categories={categories}
            projects={projects}
            onClose={() => setViewingTask(null)}
            onEdit={() => { setViewingTask(null); handleOpenModal(viewingTask); }}
          />
        )}

        {extendingTask && (
          <ExtendRecurringModal
            taskTitle={extendingTask.title}
            onClose={() => setExtendingTask(null)}
            onExtend={(count) => extendRecurringSeries(extendingTask.id, count)}
            onEnd={() => endRecurringSeries(extendingTask.id)}
          />
        )}

        {reviewingTask && (
          <TaskReviewModal
            task={reviewingTask}
            onClose={() => setReviewingTask(null)}
            onSave={(reviewText) => { updateTask(reviewingTask.id, { review: reviewText }); setReviewingTask(null); }}
          />
        )}

        <DayClearedCelebration celebration={celebration} onDone={clearCelebration} />

        {isListModalOpen && (
          editingList?.type === 'document' || (!editingList && isListModalOpen) ? (
            <QuickListDocumentEditor
              list={editingList?.type === 'document' ? editingList : undefined}
              onClose={() => { setIsListModalOpen(false); setEditingList(undefined); }}
              onSave={async (listData, options) => {
                const savedList = await saveList(listData, options);
                if (!options?.suppressToast) {
                  setIsListModalOpen(false);
                  setEditingList(undefined);
                } else if (savedList && !editingList) {
                  setEditingList(savedList);
                }
              }}
              onDelete={deleteList}
            />
          ) : (
            <QuickListEditorModal
              list={editingList}
              onClose={() => { setIsListModalOpen(false); setEditingList(undefined); }}
              onSave={async (listData, options) => {
                const savedList = await saveList(listData, options);
                if (!options?.suppressToast) {
                  setIsListModalOpen(false);
                  setEditingList(undefined);
                } else if (savedList && !editingList) {
                  setEditingList(savedList);
                }
              }}
              onDelete={deleteList}
            />
          )
        )}

        {/* Delete Confirmation Modals */}
        <DeleteConfirmationModals
          deleteConfig={deleteConfig}
          pendingDelete={pendingDelete}
          onDeleteInstance={(id) => deleteTask(id, 'one', true).then(() => setDeleteConfig(null))}
          onDeleteAll={(id) => deleteTask(id, 'all', true).then(() => setDeleteConfig(null))}
          onDeleteFollowing={(id) => deleteTask(id, 'following', true).then(() => setDeleteConfig(null))}
          onConfirmPending={() => {
            if (pendingDelete) deleteTask(pendingDelete.id, pendingDelete.deleteType, true).then(() => setPendingDelete(null));
          }}
          onCancelDelete={() => setDeleteConfig(null)}
          onCancelPending={() => setPendingDelete(null)}
        />
      </main>

      <InstallPrompt />
      <DailyReminderPrompt />
    </div>
  );
};

const AppWithErrorBoundary: React.FC = () => (
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);

export default AppWithErrorBoundary;
