import { useCallback } from 'react';
import { useSync } from '../context/SyncContext';

/**
 * CUSTOM HOOK: useDataSync
 *
 * Provides easy-to-use mutation wrapper with automatic sync
 *
 * Usage:
 * const { createUserWithSync, updateTaskWithSync } = useDataSync();
 *
 * // In handler:
 * const newUser = await createUserWithSync(userData);
 * // Automatically calls invalidateQueries
 */

export const useDataSync = () => {
  const { invalidateQueries } = useSync();

  // User Management Sync Wrappers
  const createUserWithSync = useCallback(async (api, userData) => {
    const response = await api.post('/users', userData);
    await invalidateQueries('create-user', {
      team_id: userData.team_id,
      branch_id: userData.branch_id,
    });
    return response.data;
  }, [invalidateQueries]);

  const updateUserWithSync = useCallback(async (api, userId, userData) => {
    const response = await api.patch(`/users/${userId}`, userData);
    await invalidateQueries('update-user', {
      team_id: userData.team_id,
      branch_id: userData.branch_id,
    });
    return response.data;
  }, [invalidateQueries]);

  const deleteUserWithSync = useCallback(async (api, userId, userData = {}) => {
    await api.delete(`/users/${userId}`);
    await invalidateQueries('delete-user', userData);
  }, [invalidateQueries]);

  const changeUserRoleWithSync = useCallback(async (api, userId, userData) => {
    const response = await api.patch(`/users/${userId}/role`, userData);
    await invalidateQueries('change-role', {
      team_id: userData.team_id,
      branch_id: userData.branch_id,
    });
    return response.data;
  }, [invalidateQueries]);

  // Branch Management Sync Wrappers
  const createBranchWithSync = useCallback(async (api, branchData) => {
    const response = await api.post('/branches', branchData);
    await invalidateQueries('create-branch');
    return response.data;
  }, [invalidateQueries]);

  const updateBranchWithSync = useCallback(async (api, branchId, branchData) => {
    const response = await api.patch(`/branches/${branchId}`, branchData);
    await invalidateQueries('update-branch');
    return response.data;
  }, [invalidateQueries]);

  const deleteBranchWithSync = useCallback(async (api, branchId) => {
    await api.delete(`/branches/${branchId}`);
    await invalidateQueries('delete-branch');
  }, [invalidateQueries]);

  // Team Management Sync Wrappers
  const createTeamWithSync = useCallback(async (api, teamData) => {
    const response = await api.post('/teams', teamData);
    await invalidateQueries('create-team', {
      branch_id: teamData.branch_id,
    });
    return response.data;
  }, [invalidateQueries]);

  const updateTeamWithSync = useCallback(async (api, teamId, teamData) => {
    const response = await api.patch(`/teams/${teamId}`, teamData);
    await invalidateQueries('update-team', {
      branch_id: teamData.branch_id,
    });
    return response.data;
  }, [invalidateQueries]);

  const deleteTeamWithSync = useCallback(async (api, teamId, branchId) => {
    await api.delete(`/teams/${teamId}`);
    await invalidateQueries('delete-team', {
      branch_id: branchId,
    });
  }, [invalidateQueries]);

  // Task Management Sync Wrappers
  const createTaskWithSync = useCallback(async (api, taskData) => {
    const response = await api.post('/tasks', taskData);
    await invalidateQueries('create-task', {
      branch_id: taskData.branch_id,
      team_id: taskData.team_id,
    });
    return response.data;
  }, [invalidateQueries]);

  const updateTaskWithSync = useCallback(async (api, taskId, taskData) => {
    const response = await api.patch(`/tasks/${taskId}`, taskData);
    await invalidateQueries('update-task', {
      branch_id: taskData.branch_id,
      team_id: taskData.team_id,
      state: taskData.state,
      assigned_to: taskData.assigned_to,
    });
    return response.data;
  }, [invalidateQueries]);

  const assignTaskWithSync = useCallback(async (api, taskId, taskData) => {
    const response = await api.patch(`/tasks/${taskId}`, {
      assigned_to: taskData.assigned_to,
    });
    await invalidateQueries('assign-task', {
      assigned_to: taskData.assigned_to,
      state: taskData.state,
    });
    return response.data;
  }, [invalidateQueries]);

  const startTaskWithSync = useCallback(async (api, taskId, taskData) => {
    const response = await api.patch(`/tasks/${taskId}`, {
      state: 'In Progress',
    });
    await invalidateQueries('start-task', {
      state: 'In Progress',
    });
    return response.data;
  }, [invalidateQueries]);

  const completeTaskWithSync = useCallback(async (api, taskId, taskData) => {
    const response = await api.patch(`/tasks/${taskId}`, {
      state: taskData.state,
    });
    await invalidateQueries('complete-task', {
      branch_id: taskData.branch_id,
      team_id: taskData.team_id,
      state: taskData.state,
    });
    return response.data;
  }, [invalidateQueries]);

  const deleteTaskWithSync = useCallback(async (api, taskId) => {
    await api.delete(`/tasks/${taskId}`);
    await invalidateQueries('delete-task');
  }, [invalidateQueries]);

  // Attendance Sync Wrapper
  const markAttendanceWithSync = useCallback(async (api, attendanceData) => {
    const response = await api.post('/attendance', attendanceData);
    await invalidateQueries('mark-attendance');
    return response.data;
  }, [invalidateQueries]);

  // Daily Work Sync Wrappers
  const addDailyWorkWithSync = useCallback(async (api, workData) => {
    const response = await api.post('/daily-work/entries', workData);
    await invalidateQueries('add-daily-work');
    return response.data;
  }, [invalidateQueries]);

  const updateDailyWorkWithSync = useCallback(async (api, entryId, workData) => {
    const response = await api.patch(`/daily-work/entries/${entryId}`, workData);
    await invalidateQueries('update-daily-work');
    return response.data;
  }, [invalidateQueries]);

  return {
    // User Management
    createUserWithSync,
    updateUserWithSync,
    deleteUserWithSync,
    changeUserRoleWithSync,

    // Branch Management
    createBranchWithSync,
    updateBranchWithSync,
    deleteBranchWithSync,

    // Team Management
    createTeamWithSync,
    updateTeamWithSync,
    deleteTeamWithSync,

    // Task Management
    createTaskWithSync,
    updateTaskWithSync,
    assignTaskWithSync,
    startTaskWithSync,
    completeTaskWithSync,
    deleteTaskWithSync,

    // Attendance
    markAttendanceWithSync,

    // Daily Work
    addDailyWorkWithSync,
    updateDailyWorkWithSync,
  };
};
