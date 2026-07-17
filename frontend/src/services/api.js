import axios from 'axios';
import { API_BASE_URL } from '../config/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add Authorization header from localStorage
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('access_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Handle 401 responses (unauthorized)
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && !error.config?.skipAuthRedirect) {
      // Clear token and redirect to login
      localStorage.removeItem('access_token');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

// Tasks endpoints
export const taskService = {
  // Create new task
  createTask: (data) => api.post('/tasks', data),

  // Get all tasks with filters
  getTasks: (params = {}) => api.get('/tasks', { params }),

  // Get tasks created by logged-in user
  getTasksSent: (params = {}) => api.get('/tasks/send', { params }),

  // Get tasks assigned to logged-in user
  getTasksReceived: (params = {}) => api.get('/tasks/received', { params }),

  // Reopen task (only creator)
  reopenTask: (id) => api.post(`/tasks/${id}/reopen`),

  // Get single task
  getTaskById: (id) => api.get(`/tasks/${id}`),

  // Update task
  updateTask: (id, data) => api.patch(`/tasks/${id}`, data),

  // Assign task (uses update endpoint)
  assignTask: (id, data) => api.patch(`/tasks/${id}`, data),

  // Resolve task
  resolveTask: (id, data) => api.post(`/tasks/${id}/resolve`, data),

  // Close task
  closeTask: (id) => api.post(`/tasks/${id}/close`),

  // Cancel task
  cancelTask: (id) => api.post(`/tasks/${id}/cancel`),

  // Quick search
  searchTasks: (q) => api.get('/tasks/search/quick', { params: { q } }),
};

// Users endpoints
export const userService = {
  // Get users by team
  getUsersByTeam: (teamName) => api.get(`/users/team/${encodeURIComponent(teamName)}`),
};

// Notifications endpoints
export const notificationService = {
  // Get notifications for current user
  getNotifications: (params = {}) => api.get('/notifications', { params }),

  // Get unread notification count
  getUnreadCount: () => api.get('/notifications/unread-count'),

  // Mark single notification as read
  markAsRead: (notificationId) => api.patch(`/notifications/${notificationId}/read`),

  // Mark all notifications as read
  markAllAsRead: () => api.patch('/notifications/mark-all-read'),

  // Delete a notification
  deleteNotification: (notificationId) => api.delete(`/notifications/${notificationId}`),
};

// Task Comments endpoints
export const commentService = {
  // Get all comments for a task
  getComments: (taskId) => api.get(`/tasks/${taskId}/comments`),

  // Add a comment to a task
  addComment: (taskId, data) => api.post(`/tasks/${taskId}/comments`, data),

  // Update a comment
  updateComment: (commentId, data) => api.patch(`/tasks/task-comments/${commentId}`, data),

  // Delete a comment (soft delete)
  deleteComment: (commentId) => api.delete(`/tasks/task-comments/${commentId}`),
};

// Dashboard endpoints
export const dashboardService = {
  // Get dashboard summary (card counts)
  getSummary: () => api.get('/dashboard/summary'),

  // Get current day tasks with optional filters
  getCurrentDayTasks: (params = {}) => api.get('/dashboard/current-tasks', { params }),

  // Get task details for read-only modal
  getTaskDetails: (taskId) => api.get(`/tasks/${taskId}/details`),
};

// Daily Work endpoints
export const dailyWorkService = {
  // Get active work types for dropdowns
  getDailyWorkTypes: () => api.get('/daily-work/types'),

  // Get current user's today daily work
  getMyTodayDailyWork: () => api.get('/daily-work/today'),

  // Add daily work entry
  addDailyWorkEntry: (data) => api.post('/daily-work/entries', data),

  // Get current user's daily work history
  getMyDailyWorkHistory: (params = {}) => api.get('/daily-work/my-history', { params }),

  // Update daily work entry
  updateDailyWorkEntry: (entryId, data) => api.patch(`/daily-work/entries/${entryId}`, data),

  // Update daily work status only
  updateDailyWorkStatus: (entryId, status, adminRemark = null) => {
    const payload = { status };
    if (adminRemark) {
      payload.admin_remark = adminRemark;
    }
    console.log(`[API] PATCH /daily-work/entries/${entryId}/status`, payload);
    return api.patch(`/daily-work/entries/${entryId}/status`, payload);
  },

  // Get all daily work entries with filters (admin only)
  getAllDailyWorkEntries: (filters = {}) => {
    const params = {};

    // Only add non-empty filters to params
    if (filters.date) params.date = filters.date;
    if (filters.start_date) params.start_date = filters.start_date;
    if (filters.end_date) params.end_date = filters.end_date;
    if (filters.employee_id) params.employee_id = filters.employee_id;
    if (filters.team) params.team = filters.team;
    if (filters.work_type_id) params.work_type_id = filters.work_type_id;
    if (filters.status) params.status = filters.status;
    if (filters.platform) params.platform = filters.platform;

    return api.get('/daily-work/manage', { params });
  },

  // Phase 5: Reports endpoints
  getDailyWorkReportSummary: (params = {}) => api.get('/daily-work/reports/summary', { params }),

  getDailyWorkRepeatAnalysis: (params = {}) => api.get('/daily-work/reports/repeat-analysis', { params }),
};

export default api;
