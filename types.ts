
export enum TaskStatus {
  TODO = 'TODO',
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED'
}

export enum TaskPriority {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  URGENT = 'URGENT'
}

export enum RecurrencePattern {
  DAILY = 'DAILY',
  WEEKLY = 'WEEKLY',
  MONTHLY = 'MONTHLY',
  WEEKDAYS = 'WEEKDAYS'
}

export enum ProjectStatus {
  ACTIVE = 'ACTIVE',
  PAUSED = 'PAUSED',
  COMPLETED = 'COMPLETED'
}

export type ViewType = 'LIST' | 'KANBAN' | 'DASHBOARD' | 'SETTINGS' | 'LISTS' | 'PROJECTS' | 'ADMIN_FEEDBACK' | 'ADMIN_ANALYTICS' | 'INTEGRATIONS' | 'SUMMIT' | 'CIRCLES';

export interface AdminAnalyticsData {
  total_users: number;
  total_tasks: number;
  tasks_completed: number;
  tasks_completion_rate: number;
  total_quick_lists: number;
  total_feedback: number;
}

export interface MyStats {
  xp: number;
  pillars: {
    execute: number;
    plan: number;
    organise: number;
    improve: number;
  };
  adjustments: number;
  completed: number;
  streaks: {
    current: number;
    best: number;
    last_completed_date: string | null;
  };
  rank: {
    title: string;
    emoji: string;
    min_xp: number;
    progress_pct: number;
    position: number | null;
    total_users: number;
    percentile?: number;
  };
  next_rank: {
    title: string;
    emoji: string;
    min_xp: number;
    xp_to_next: number;
  } | null;
  milestones: {
    next: number | null;
    completed: number;
    remaining: number;
  };
  rule_version: string;
  rules: MyStatsRules;
  limits: MyStatsLimits;
  backfill_source: string;
}

export interface MyStatsRules {
  task_priority_xp: Record<string, number>;
  task_priority_fallback_xp: number;
  pillar_activities: {
    daily_planned: number;
    weekly_planned: number;
    category_established: number;
    quick_list_established: number;
    weekly_review_completed: number;
  };
  zen_ranks: Array<{ title: string; emoji: string; min_xp: number }>;
  completion_milestones: number[];
}

export interface MyStatsLimits {
  weekly_plan_min_days: number;
  weekly_plan_window_days: number;
  category_task_threshold: number;
  category_weekly_cap: number;
  quick_list_item_threshold: number;
  quick_list_weekly_cap: number;
  streak_milestones: number[];
  planning_streak_weeks: number;
}

export type AchievementCategory =
  | 'milestone'
  | 'rank'
  | 'streak'
  | 'pillar'
  | 'competition'
  | 'challenge';

export interface AchievementCatalogueEntry {
  key: string;
  title: string;
  description: string;
  category: AchievementCategory;
}

export interface EarnedAchievement extends AchievementCatalogueEntry {
  period_key: string;
  awarded_at: string;
  evidence: Record<string, unknown> | null;
}

export interface GalleryBadge {
  source: string;
  key: string;
  title: string;
  description: string;
  earned_at: string;
  evidence: Record<string, unknown> | null;
  reconstructed: boolean;
}

export interface AchievementRecommendation extends AchievementCatalogueEntry {
  progress: {
    current: number;
    target: number;
    pct: number;
  };
}

export interface AchievementsResponse {
  achievements: EarnedAchievement[];
  catalogue: AchievementCatalogueEntry[];
  gallery: GalleryBadge[];
  recommendations: AchievementRecommendation[];
}

export interface AdminAnalyticsTimeSeriesData {
  date: string;
  users_joined: number;
  tasks_created: number;
  tasks_completed: number;
  lists_created: number;
  feedback_submitted: number;
}

export interface CancelReasonData {
  reason: string;
  count: number;
}

export interface ChurnAnalyticsData {
  task_outcomes: {
    completed: number;
    cancelled: number;
    abandoned: number;
    carried_over: number;
  };
  user_retention: {
    active: number;
    churned: number;
  };
  cancel_reasons: CancelReasonData[];
}

// --- Jira Integration Types ---

export interface JiraConnection {
  id: string;
  user_id: string;
  cloud_id: string;
  site_name: string;
  atlassian_email: string;
  token_expires_at: string;
  created_at: string;
}

export interface JiraProject {
  id: string;
  user_id: string;
  connection_id: string;
  project_id: string;
  project_key: string;
  project_name: string;
  last_synced_at: string | null;
  created_at: string;
}

export interface JiraIssue {
  id: string;
  key: string;
  summary: string;
  description?: string;
  status: string;
  statusCategory: string;
  priority?: string;
  parentId?: string;
  parentKey?: string;
  issueType?: string;
}

export interface JiraTaskMapping {
  id: string;
  user_id: string;
  task_id: string;
  jira_project_id: string;
  jira_issue_id: string;
  jira_issue_key: string;
  jira_parent_id: string | null;
  jira_status: string;
  last_synced_at: string;
  created_at: string;
}

export interface TaskCategory {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  color: string;
  createdAt: number;
}

export interface ProjectMilestone {
  id: string;
  projectId: string;
  title: string;
  dueDate: string | null;
  completed: boolean;
  createdAt: number;
}

export interface Project {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  color: string;
  status: ProjectStatus;
  startDate: string | null;
  targetDate: string | null;
  createdAt: number;
  updatedAt: number;
  taskCount: number;
  completedTaskCount: number;
  progress: number;
  milestones: ProjectMilestone[];
}

export interface Task {
  id: string;
  user_id: string;
  parentId: string | null;
  categoryId?: string | null;
  projectId?: string | null;
  title: string;
  description: string;
  status: TaskStatus;
  priority?: TaskPriority;
  completion: number; // 0 to 100
  date: string; // ISO String (YYYY-MM-DD)
  duration?: number; // Minutes
  startTime?: string; // HH:mm
  cancelReason?: string;
  carryOverReason?: string;
  carriedOverTo?: string; // Date string
  carriedOverFrom?: string; // Date string
  // Recurring task fields
  isRecurring?: boolean;
  recurrencePattern?: RecurrencePattern;
  recurrenceEndDate?: string; // ISO String (YYYY-MM-DD)
  recurringParentId?: string; // Original recurring task ID
  review?: string; // User feedback on completed tasks
  createdAt: number;
  updatedAt: number;
}


export type ListType = 'bullet' | 'checkbox' | 'numbered' | 'document';

// Block types for document mode
export type BlockType = 'paragraph' | 'heading' | 'bullet' | 'checkbox' | 'numbered' | 'blockquote' | 'divider';

// Block interface for document content
export interface Block {
  id: string;
  type: BlockType;
  content: string;
  checked?: boolean;      // For checkbox blocks
  level?: 1 | 2 | 3;     // For headings (h1, h2, h3)
  indent?: number;        // 0-3 for nesting depth
  order: number;
}

export interface ListItem {
  id: string;
  content: string;
  checked: boolean;
  order: number;
}

export interface QuickList {
  id: string;
  user_id: string;
  title: string;
  type: ListType;
  items: ListItem[];      // For bullet/checkbox/numbered lists
  blocks?: Block[];       // For document type
  color?: string;
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
}

export type FeedbackCategory = 'bug' | 'general' | 'question' | 'feature';

export interface Feedback {
  id: string;
  user_id?: string;
  category: FeedbackCategory;
  message: string;
  email?: string;
  created_at: string;
}

// =====================================================
// Push Notifications Types
// =====================================================

export enum NotificationType {
  TASK_REMINDER = 'task_reminder',
  MCP_TASK_CREATED = 'mcp_task_created',
  MCP_TASK_UPDATED = 'mcp_task_updated',
  MCP_TASK_DELETED = 'mcp_task_deleted',
  MCP_LIST_CREATED = 'mcp_list_created',
  MCP_LIST_UPDATED = 'mcp_list_updated',
  MCP_LIST_DELETED = 'mcp_list_deleted',
  MCP_CATEGORY_CREATED = 'mcp_category_created',
  MCP_CATEGORY_UPDATED = 'mcp_category_updated',
  MCP_CATEGORY_DELETED = 'mcp_category_deleted',
  DAILY_PLAN = 'daily_plan',
  CIRCLE_INVITE = 'circle_invite',
  CIRCLE_ACTIVITY = 'circle_activity',
  PRODUCT_UPDATES = 'product_updates',
}

export enum NotificationStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  SENT = 'sent',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export interface PushSubscription {
  id: string;
  user_id: string;
  endpoint: string;
  device_id?: string | null;
  p256dh_key: string;
  auth_key: string;
  device_name?: string;
  user_agent?: string;
  is_active: boolean;
  deactivated_reason?: string | null;
  created_at: string;
  updated_at: string;
  last_notified_at?: string;
}

export interface NotificationPreference {
  id: string;
  user_id: string;
  notification_type: NotificationType;
  enabled: boolean;
  reminder_minutes: number; // For task reminders
  quiet_hours_start?: string; // TIME format HH:MM:SS
  quiet_hours_end?: string; // TIME format HH:MM:SS
  reminder_time?: string; // Daily plan only, HH:MM:SS
  weekend_enabled?: boolean; // Daily plan only
  show_task_titles?: boolean; // Daily plan only
  created_at: string;
  updated_at: string;
}

export interface DailyPlanSettings {
  enabled: boolean;
  reminder_time: string; // HH:MM
  weekend_enabled: boolean;
  show_task_titles: boolean;
}

export interface EngagementStatus {
  date: string;
  state:
    | 'unplanned'
    | 'planned_today'
    | 'planned_advance'
    | 'sent'
    | 'pending'
    | 'processing'
    | 'expired'
    | 'quiet'
    | 'planned'
    | 'disabled'
    | 'duplicate';
  planned_at: string | null;
  planned_advance: boolean;
  reminder: DailyPlanSettings & {
    sent_at: string | null;
    suppressed_reason: string | null;
    queue_status: NotificationStatus | null;
  };
}

export type EngagementEventName = 'displayed' | 'clicked' | 'dismissed';

export interface WeeklyReviewStatus {
  last_finished_week: string;
  default_week_start: string;
  completed_weeks: string[];
}

export interface WeeklyReviewCompletion {
  iso_week: string;
  week_start: string;
  completed_at: string;
  awarded: boolean;
  xp: number;
}

export interface EngagementEventInput {
  event_id: string;
  event: EngagementEventName;
  queue_id?: string | null;
  category?: string | null;
  variant_key?: string | null;
  occurred_at?: string;
}

export interface NotificationQueue {
  id: string;
  user_id: string;
  notification_type: NotificationType;
  title: string;
  body: string;
  icon?: string;
  badge?: string;
  tag?: string;
  data?: Record<string, any>;
  scheduled_for: string;
  status: NotificationStatus;
  attempts: number;
  error_message?: string;
  created_at: string;
  sent_at?: string;
}

export interface NotificationLog {
  id: string;
  user_id: string;
  subscription_id?: string;
  notification_type: NotificationType;
  title: string;
  body: string;
  data?: Record<string, any>;
  status: NotificationStatus;
  error_message?: string;
  response_code?: number;
  created_at: string;
}

export interface NotificationPayload {
  title: string;
  body: string;
  icon?: string;
  badge?: string;
  tag?: string;
  data?: {
    type: NotificationType;
    url?: string;
    taskId?: string;
    listId?: string;
    categoryId?: string;
    [key: string]: any;
  };
  actions?: Array<{
    action: string;
    title: string;
    icon?: string;
  }>;
}

export interface WebPushSubscription {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

export interface MyProfile {
  username: string | null;
  leaderboard_opt_in: boolean;
  leaderboard_joined_at: string | null;
  share_activity_feed: boolean;
  username_changed_at: string | null;
  can_change_username_at: string | null;
  username_cooldown_days: number;
  username_grace_days: number;
}

export interface UsernameAvailability {
  username: string;
  available: boolean;
  reason: 'invalid' | 'taken' | null;
}

export interface LeaderboardEntry {
  position: number;
  user_id: string;
  username: string;
  display_name: string;
  xp: number;
  pillars: {
    execute: number;
    plan: number;
    organise: number;
    improve: number;
  };
}

export interface LeaderboardPage {
  entries: LeaderboardEntry[];
  total: number;
  limit: number;
  offset: number;
  me: { position: number | null; total_users: number };
}

export interface CrownHolder {
  user_id: string;
  username: string;
  display_name: string;
  started_at: string | null;
  xp_at_start: number;
  estimated: boolean;
}

export interface CrownChallenger {
  position: number;
  username: string;
  display_name: string;
  xp: number;
}

export interface CrownState {
  holder: CrownHolder | null;
  challengers: CrownChallenger[];
  total: number;
}

export interface WeeklyPosition {
  xp: number;
  position: number | null;
  total_users: number;
  joined: boolean;
}

export interface LeaderboardMe {
  joined: boolean;
  username: string | null;
  rank: { position: number | null; total_users: number };
  week: WeeklyPosition;
  provisional_hours: number;
}

export interface WeeklyLadderWeek {
  iso_week: string;
  week_start: string;
  provisional: boolean;
  data_source: 'authoritative' | 'reconstructed';
  entries: Array<{
    rank: number | null;
    username: string;
    display_name: string;
    xp: number;
  }>;
}

export interface WeeklyLadderHistory {
  weeks: WeeklyLadderWeek[];
  limit_weeks: number;
  provisional_hours: number;
}

// ==================== Circles & inbox ====================

export interface PillarSplit {
  execute: number;
  plan: number;
  organise: number;
  improve: number;
}

export type CircleRole = 'owner' | 'member';

export interface CircleSummary {
  id: string;
  name: string;
  description: string;
  member_cap: number;
  member_count: number;
  role: CircleRole | null;
  join_code: string;
  share_path: string;
  created_at: string;
  archived_at: string | null;
}

export interface CircleMemberSummary {
  user_id: string;
  username: string;
  display_name: string;
  role: CircleRole;
  joined_at: string;
  xp: number;
  pillars: PillarSplit;
  completed: number;
  current_streak: number;
}

export interface CircleDetail extends CircleSummary {
  members: CircleMemberSummary[];
  can_manage: boolean;
}

export interface CircleJoinResult {
  circle_id: string;
  name: string;
  already_member: boolean;
}

export interface MyCircleInvite {
  invite_id: number;
  token: string;
  circle_id: string;
  circle_name: string;
  inviter: string;
  expires_at: string;
}

export interface CirclePendingInvite {
  invite_id: number;
  email: string | null;
  invited_user_id: string | null;
  expires_at: string;
  created_at: string;
}

export interface CircleInviteResult {
  invite_id: number;
  circle_id: string;
  channel: 'handle' | 'email';
  username: string | null;
  circle_name: string;
  inviter: string;
  token: string;
  expires_at: string;
}

export type CircleWindow = 'day' | 'week' | 'all';

export type CircleBadge = 'gold' | 'silver' | 'bronze';

export interface CircleLeaderboardEntry {
  rank: number;
  user_id: string;
  username: string;
  display_name: string;
  xp: number;
  completed: number;
  pillars: PillarSplit;
  first_at: string | null;
  badge: CircleBadge | null;
}

export interface CircleLeaderboard {
  window: CircleWindow;
  entries: CircleLeaderboardEntry[];
}

export interface CircleFeedEntry {
  day: string;
  user_id: string;
  username: string;
  display_name: string;
  xp: number;
  completed: number;
  pillars: PillarSplit;
}

export interface CircleFeed {
  days: number;
  share_activity_feed: boolean;
  entries: CircleFeedEntry[];
}

export type ChallengeMetric = 'xp' | 'completions' | 'active_days';

export interface CircleChallenge {
  id: string;
  template: string;
  title: string;
  metric: ChallengeMetric;
  target: number;
  progress: number | null;
  percent: number | null;
  starts_at: string;
  ends_at: string;
  completed_at: string | null;
  succeeded: boolean | null;
  cancelled_at: string | null;
  days_left: number;
  is_owner: boolean;
}

export interface CircleChallengeTemplate {
  key: string;
  title: string;
  description: string;
  metric: ChallengeMetric;
  unit: string;
  per_member_week: number;
}

export interface CircleChallenges {
  active: CircleChallenge | null;
  history: CircleChallenge[];
  templates: CircleChallengeTemplate[];
  max_weeks: number;
  can_manage: boolean;
}

export interface WeeklyRecapBadge {
  key: string;
  title: string;
  period_key: string;
  awarded_at: string;
}

export interface WeeklyRecap {
  week_start: string;
  iso_week: string;
  xp: number;
  completions: number;
  active_days: number;
  best_day: { date: string; xp: number } | null;
  current_streak: number;
  rank: { now: number | null; last_week: number | null; change: number | null };
  badges: WeeklyRecapBadge[];
}

export interface InboxItem {
  id: string;
  kind: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
  read_at: string | null;
  created_at: string;
}

export interface InboxPage {
  items: InboxItem[];
  unread_count: number;
}
