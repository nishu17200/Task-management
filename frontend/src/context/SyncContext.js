import React, { createContext, useContext, useCallback, useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';

/**
 * REAL-TIME SYNCHRONIZATION CONTEXT
 *
 * Purpose: Centralized cache invalidation and data synchronization
 * Strategy: After every mutation, invalidate affected query keys
 *
 * Usage:
 * const { invalidateQueries, syncData } = useSync();
 *
 * After API call:
 * await invalidateQueries(['users', 'teams', 'branches', 'tasks']);
 */

const SyncContext = createContext();

// Define query key groups for invalidation
export const QUERY_KEYS = {
  // Branch Management
  branches: 'branches',
  branchesActive: 'branches-active',
  branchDetails: (id) => ['branch-details', id],

  // Team Management
  teams: 'teams',
  teamsActive: 'teams-active',
  teamsByBranch: (branchId) => ['teams-by-branch', branchId],
  teamDetails: (id) => ['team-details', id],

  // User Management
  users: 'users',
  usersActive: 'users-active',
  usersByTeam: (teamId) => ['users-by-team', teamId],
  usersByBranch: (branchId) => ['users-by-branch', branchId],
  userDetails: (id) => ['user-details', id],
  me: 'me',

  // Task Management
  tasks: 'tasks',
  tasksByState: (state) => ['tasks-by-state', state],
  tasksByAssignee: (userId) => ['tasks-by-assignee', userId],
  tasksByTeam: (teamId) => ['tasks-by-team', teamId],
  tasksByBranch: (branchId) => ['tasks-by-branch', branchId],
  taskDetails: (id) => ['task-details', id],
  tasksSent: 'tasks-sent',
  tasksReceived: 'tasks-received',

  // Dashboard & Analytics
  dashboardSummary: 'dashboard-summary',
  dashboardAdmin: 'dashboard-admin',
  dashboardManager: (branchId) => ['dashboard-manager', branchId],
  dashboardTeamLead: (teamId) => ['dashboard-team-lead', teamId],
  dashboardEmployee: 'dashboard-employee',

  // Analysis & Reports
  taskAnalysis: 'task-analysis',
  branchAnalysis: (branchId) => ['branch-analysis', branchId],
  taskStats: 'task-stats',

  // Notifications
  notifications: 'notifications',
  notificationsUnread: 'notifications-unread',

  // Attendance
  attendance: 'attendance',
  attendanceSummary: 'attendance-summary',

  // Birthdays
  birthdays: 'birthdays',
  birthdaysList: 'birthdays-list',

  // Daily Work
  dailyWork: 'daily-work',
  dailyWorkHistory: 'daily-work-history',
  dailyWorkToday: 'daily-work-today',
};

/**
 * Mutation type triggers
 * Defines which queries to invalidate based on mutation type
 */
const MUTATION_INVALIDATION_MAP = {
  // Branch mutations
  'create-branch': () => [QUERY_KEYS.branches, QUERY_KEYS.branchesActive, QUERY_KEYS.dashboardSummary, QUERY_KEYS.dashboardAdmin],
  'update-branch': () => [QUERY_KEYS.branches, QUERY_KEYS.branchesActive, QUERY_KEYS.dashboardSummary],
  'delete-branch': () => [QUERY_KEYS.branches, QUERY_KEYS.branchesActive, QUERY_KEYS.dashboardSummary],

  // Team mutations
  'create-team': (data) => [
    QUERY_KEYS.teams,
    QUERY_KEYS.teamsActive,
    QUERY_KEYS.teamsByBranch(data?.branch_id),
    QUERY_KEYS.dashboardSummary,
    QUERY_KEYS.dashboardAdmin,
  ],
  'update-team': (data) => [
    QUERY_KEYS.teams,
    QUERY_KEYS.teamsActive,
    QUERY_KEYS.teamsByBranch(data?.branch_id),
    QUERY_KEYS.dashboardSummary,
  ],
  'delete-team': (data) => [
    QUERY_KEYS.teams,
    QUERY_KEYS.teamsActive,
    QUERY_KEYS.teamsByBranch(data?.branch_id),
    QUERY_KEYS.dashboardSummary,
  ],

  // User mutations
  'create-user': (data) => [
    QUERY_KEYS.users,
    QUERY_KEYS.usersActive,
    QUERY_KEYS.usersByTeam(data?.team_id),
    QUERY_KEYS.usersByBranch(data?.branch_id),
    QUERY_KEYS.dashboardSummary,
    QUERY_KEYS.dashboardAdmin,
  ],
  'update-user': (data) => [
    QUERY_KEYS.users,
    QUERY_KEYS.usersActive,
    QUERY_KEYS.usersByTeam(data?.team_id),
    QUERY_KEYS.usersByBranch(data?.branch_id),
    QUERY_KEYS.dashboardSummary,
    QUERY_KEYS.me,
  ],
  'delete-user': (data) => [
    QUERY_KEYS.users,
    QUERY_KEYS.usersActive,
    QUERY_KEYS.usersByTeam(data?.team_id),
    QUERY_KEYS.usersByBranch(data?.branch_id),
    QUERY_KEYS.dashboardSummary,
    QUERY_KEYS.dashboardAdmin,
  ],
  'change-role': (data) => [
    QUERY_KEYS.users,
    QUERY_KEYS.usersByTeam(data?.team_id),
    QUERY_KEYS.dashboardSummary,
    QUERY_KEYS.dashboardAdmin,
    QUERY_KEYS.dashboardManager(data?.branch_id),
  ],

  // Task mutations
  'create-task': (data) => [
    QUERY_KEYS.tasks,
    QUERY_KEYS.tasksByState('New'),
    QUERY_KEYS.tasksByBranch(data?.branch_id),
    QUERY_KEYS.tasksByTeam(data?.team_id),
    QUERY_KEYS.tasksSent,
    QUERY_KEYS.dashboardSummary,
    QUERY_KEYS.dashboardAdmin,
  ],
  'update-task': (data) => [
    QUERY_KEYS.tasks,
    QUERY_KEYS.tasksByState(data?.state),
    QUERY_KEYS.tasksByAssignee(data?.assigned_to),
    QUERY_KEYS.tasksByBranch(data?.branch_id),
    QUERY_KEYS.tasksByTeam(data?.team_id),
    QUERY_KEYS.dashboardSummary,
  ],
  'assign-task': (data) => [
    QUERY_KEYS.tasks,
    QUERY_KEYS.tasksByState(data?.state),
    QUERY_KEYS.tasksByAssignee(data?.assigned_to),
    QUERY_KEYS.tasksReceived,
    QUERY_KEYS.dashboardEmployee,
    QUERY_KEYS.dashboardSummary,
  ],
  'start-task': (data) => [
    QUERY_KEYS.tasks,
    QUERY_KEYS.tasksByState('In Progress'),
    QUERY_KEYS.tasksReceived,
    QUERY_KEYS.dashboardEmployee,
    QUERY_KEYS.dashboardSummary,
  ],
  'complete-task': (data) => [
    QUERY_KEYS.tasks,
    QUERY_KEYS.tasksByState(data?.state),
    QUERY_KEYS.tasksReceived,
    QUERY_KEYS.dashboardEmployee,
    QUERY_KEYS.dashboardSummary,
    QUERY_KEYS.taskAnalysis,
    QUERY_KEYS.branchAnalysis(data?.branch_id),
  ],
  'delete-task': (data) => [
    QUERY_KEYS.tasks,
    QUERY_KEYS.tasksSent,
    QUERY_KEYS.dashboardSummary,
  ],

  // Attendance mutations
  'mark-attendance': () => [
    QUERY_KEYS.attendance,
    QUERY_KEYS.attendanceSummary,
    QUERY_KEYS.dashboardSummary,
  ],

  // Daily work mutations
  'add-daily-work': () => [
    QUERY_KEYS.dailyWork,
    QUERY_KEYS.dailyWorkHistory,
    QUERY_KEYS.dailyWorkToday,
    QUERY_KEYS.dashboardEmployee,
  ],
  'update-daily-work': () => [
    QUERY_KEYS.dailyWork,
    QUERY_KEYS.dailyWorkHistory,
  ],
};

export const SyncProvider = ({ children }) => {
  const queryClient = useQueryClient();
  const invalidationQueue = useRef([]);
  const isProcessing = useRef(false);

  /**
   * Batch invalidate queries with debouncing
   * Prevents multiple simultaneous invalidations
   */
  const processInvalidationQueue = useCallback(async () => {
    if (isProcessing.current || invalidationQueue.current.length === 0) {
      return;
    }

    isProcessing.current = true;

    try {
      // Collect all unique query keys
      const keysToInvalidate = new Set();

      invalidationQueue.current.forEach((key) => {
        if (Array.isArray(key)) {
          keysToInvalidate.add(JSON.stringify(key));
        } else {
          keysToInvalidate.add(JSON.stringify([key]));
        }
      });

      // Clear queue
      invalidationQueue.current = [];

      // Invalidate all collected keys
      for (const keyStr of keysToInvalidate) {
        const key = JSON.parse(keyStr);
        await queryClient.invalidateQueries({ queryKey: key });
      }
    } finally {
      isProcessing.current = false;
    }
  }, [queryClient]);

  /**
   * Queue invalidation for async processing
   */
  const queueInvalidation = useCallback((keys) => {
    if (Array.isArray(keys)) {
      invalidationQueue.current.push(...keys);
    } else {
      invalidationQueue.current.push(keys);
    }

    // Batch invalidations with small delay
    setTimeout(processInvalidationQueue, 50);
  }, [processInvalidationQueue]);

  /**
   * Main invalidation function
   * Usage: invalidateQueries('create-user', userData)
   */
  const invalidateQueries = useCallback((mutationType, data = {}) => {
    const keyGenerator = MUTATION_INVALIDATION_MAP[mutationType];

    if (keyGenerator) {
      const keysToInvalidate = keyGenerator(data);
      queueInvalidation(keysToInvalidate);

      console.log(`[SYNC] Invalidating queries for mutation: ${mutationType}`, {
        keys: keysToInvalidate,
        data,
      });
    } else {
      console.warn(`[SYNC] Unknown mutation type: ${mutationType}`);
    }
  }, [queueInvalidation]);

  /**
   * Manual bulk invalidation
   * Usage: invalidateAll(['users', 'tasks', 'dashboards'])
   */
  const invalidateAll = useCallback((keys) => {
    queueInvalidation(keys);
  }, [queueInvalidation]);

  /**
   * Refetch all dashboard data
   * Called after significant changes
   */
  const refetchDashboards = useCallback(async () => {
    await queryClient.refetchQueries({
      queryKey: [QUERY_KEYS.dashboardSummary],
    });
    await queryClient.refetchQueries({
      queryKey: [QUERY_KEYS.dashboardAdmin],
    });
  }, [queryClient]);

  /**
   * Broadcast sync event to other tabs/windows
   * (Future: WebSocket integration for real-time multi-user)
   */
  const broadcastSync = useCallback((mutationType, data) => {
    const event = new CustomEvent('sync', {
      detail: {
        mutationType,
        data,
        timestamp: Date.now(),
      },
    });
    window.dispatchEvent(event);
  }, []);

  /**
   * Handle sync events from other tabs
   */
  useEffect(() => {
    const handleSync = (event) => {
      const { mutationType, data } = event.detail;
      invalidateQueries(mutationType, data);
    };

    window.addEventListener('sync', handleSync);
    return () => window.removeEventListener('sync', handleSync);
  }, [invalidateQueries]);

  const value = {
    invalidateQueries,
    invalidateAll,
    refetchDashboards,
    broadcastSync,
    QUERY_KEYS,
  };

  return (
    <SyncContext.Provider value={value}>
      {children}
    </SyncContext.Provider>
  );
};

export const useSync = () => {
  const context = useContext(SyncContext);
  if (!context) {
    throw new Error('useSync must be used within SyncProvider');
  }
  return context;
};
