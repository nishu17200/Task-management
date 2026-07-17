import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { formatDateTime, formatDuration } from '../utils/dateUtils';
import api, { dashboardService } from '../services/api';
import TaskDetailsModal from './TaskDetailsModal';
import '../styles/current-day-tasks.css';

const CurrentDayTasks = ({ userRole = 'employee' }) => {
  const { token, user } = useAuth();
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedTask, setSelectedTask] = useState(null);
  const [isTaskDetailsOpen, setIsTaskDetailsOpen] = useState(false);
  const [taskDetailsLoading, setTaskDetailsLoading] = useState(false);
  const [taskDetailsError, setTaskDetailsError] = useState('');
  const [filters, setFilters] = useState({
    branch_id: null,
    team_id: null,
    team_name: null,
    employee_id: null,
    employee_name: null,
  });
  const [branchOptions, setBranchOptions] = useState([]);
  const [teamOptions, setTeamOptions] = useState([]);
  const [employeeOptions, setEmployeeOptions] = useState([]);
  const [filtersLoading, setFiltersLoading] = useState(false);

  useEffect(() => {
    if (token) {
      fetchCurrentDayTasks();
      const interval = setInterval(fetchCurrentDayTasks, 15000);
      const handleFocus = () => fetchCurrentDayTasks();
      window.addEventListener('focus', handleFocus);
      return () => {
        clearInterval(interval);
        window.removeEventListener('focus', handleFocus);
      };
    }
  }, [token, filters, userRole]);

  useEffect(() => {
    if (token && (userRole === 'admin' || userRole === 'branch-manager')) {
      fetchDropdownOptions();
    }
  }, [token, userRole, user?.branch_id, filters.branch_id, filters.team_id, filters.team_name]);

  const fetchDropdownOptions = async () => {
    setFiltersLoading(true);
    try {
      if (userRole === 'admin') {
        const selectedBranchId = filters.branch_id || null;
        const employeeParams = {};
        if (selectedBranchId) employeeParams.branch_id = selectedBranchId;
        if (filters.team_id) employeeParams.team_id = filters.team_id;

        const [branchesResponse, teamsResponse, employeesResponse] = await Promise.all([
          api.get('/branches/active'),
          api.get('/teams/active', {
            params: selectedBranchId ? { branch_id: selectedBranchId } : {},
          }),
          api.get('/users/employees/list', { params: employeeParams }),
        ]);

        setBranchOptions(branchesResponse.data || []);
        setTeamOptions(teamsResponse.data || []);
        setEmployeeOptions(employeesResponse.data || []);
        return;
      }

      if (userRole === 'branch-manager') {
        const branchId = user?.branch_id || null;
        const employeeParams = {};
        if (filters.team_id) employeeParams.team_id = filters.team_id;

        const [teamsResponse, employeesResponse] = await Promise.all([
          api.get('/teams/active', {
            params: branchId ? { branch_id: branchId } : {},
          }),
          api.get('/users/employees/list', { params: employeeParams }),
        ]);

        setTeamOptions(teamsResponse.data || []);
        setEmployeeOptions(employeesResponse.data || []);
      }
    } catch (err) {
      console.error('Error fetching current task filter options:', err);
    } finally {
      setFiltersLoading(false);
    }
  };

  const fetchCurrentDayTasks = async () => {
    if (!token) return;
    setLoading(true);
    try {
      const params = { page: 1, page_size: filters.team_name ? 1000 : 50 };
      if (filters.branch_id) params.branch_id = filters.branch_id;
      if (filters.team_id) params.team_id = filters.team_id;
      if (filters.employee_id) params.employee_id = filters.employee_id;
      if (filters.employee_name) params.employee_name = filters.employee_name;

      const response = await dashboardService.getCurrentDayTasks(params);
      let currentTasks = response.data.items || [];

      if (filters.team_name && !filters.branch_id) {
        currentTasks = currentTasks.filter(
          task => (task.team_name || '').trim().toLowerCase() === filters.team_name.trim().toLowerCase()
        );
      }

      setTasks(currentTasks);
      setError(null);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to fetch current day tasks');
      console.error('Error fetching current day tasks:', err);
    } finally {
      setLoading(false);
    }
  };

  const openTaskDetails = async (taskId) => {
    setTaskDetailsLoading(true);
    setTaskDetailsError('');

    try {
      const response = await dashboardService.getTaskDetails(taskId);
      setSelectedTask(response.data || response);
      setIsTaskDetailsOpen(true);
    } catch (error) {
      setTaskDetailsError(
        error?.response?.data?.detail || 'Failed to load task details.'
      );
      console.error('Error fetching task details:', error);
    } finally {
      setTaskDetailsLoading(false);
    }
  };

  const getStatusBadgeClass = (state) => {
    const stateMap = {
      'New': 'status-new',
      'In Progress': 'status-in-progress',
      'Resolved': 'status-resolved',
      'Closed': 'status-closed',
      'On Hold': 'status-on-hold',
      'Reopened': 'status-reopened',
      'Canceled': 'status-canceled',
    };
    return `status-badge ${stateMap[state] || 'status-new'}`;
  };

  const handleBranchChange = (e) => {
    const branchId = e.target.value ? parseInt(e.target.value) : null;
    setFilters(prev => ({
      ...prev,
      branch_id: branchId,
      team_id: null,
      team_name: null,
      employee_id: null,
      employee_name: null,
    }));
  };

  const handleTeamChange = (e) => {
    const value = e.target.value;

    if (!value) {
      setFilters(prev => ({
        ...prev,
        team_id: null,
        team_name: null,
        employee_id: null,
        employee_name: null,
      }));
      return;
    }

    if (value.startsWith('team-name:')) {
      setFilters(prev => ({
        ...prev,
        team_id: null,
        team_name: value.replace('team-name:', ''),
        employee_id: null,
        employee_name: null,
      }));
      return;
    }

    setFilters(prev => ({
      ...prev,
      team_id: parseInt(value),
      team_name: null,
      employee_id: null,
      employee_name: null,
    }));
  };

  const handleEmployeeChange = (e) => {
    const employeeName = e.target.value || null;
    setFilters(prev => ({ ...prev, employee_id: null, employee_name: employeeName }));
  };

  const getTeamSelectValue = () => {
    if (filters.team_name) return `team-name:${filters.team_name}`;
    return filters.team_id || '';
  };

  const getVisibleTeamOptions = () => {
    if (userRole !== 'admin' || filters.branch_id) {
      return teamOptions.map(team => ({
        key: team.id,
        value: String(team.id),
        label: team.name,
      }));
    }

    return Array.from(
      new Map(
        teamOptions
          .filter(team => team?.name)
          .map(team => [
            team.name.trim().toLowerCase(),
            {
              key: `team-name:${team.name.trim().toLowerCase()}`,
              value: `team-name:${team.name.trim()}`,
              label: team.name.trim(),
            },
          ])
      ).values()
    ).sort((a, b) => a.label.localeCompare(b.label));
  };

  const getVisibleEmployeeOptions = () => {
    const scopedEmployees = !filters.team_name
      ? employeeOptions
      : employeeOptions.filter(employee => {
        const selectedTeamIds = new Set(
          teamOptions
            .filter(team => (team.name || '').trim().toLowerCase() === filters.team_name.trim().toLowerCase())
            .map(team => String(team.id))
        );
        return selectedTeamIds.has(String(employee.team_id));
      });

    return Array.from(
      new Map(
        scopedEmployees
          .filter(employee => employee?.full_name)
          .map(employee => [
            employee.full_name.trim().toLowerCase(),
            {
              key: employee.full_name.trim().toLowerCase(),
              value: employee.full_name.trim(),
              label: employee.full_name.trim(),
            },
          ])
      ).values()
    ).sort((a, b) => a.label.localeCompare(b.label));
  };

  const visibleTeamOptions = getVisibleTeamOptions();
  const visibleEmployeeOptions = getVisibleEmployeeOptions();

  return (
    <>
      <motion.div
        className="current-day-tasks-container"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <div className="section-header">
          <h2>📋 Current Day Tasks</h2>
          <p className="section-subtitle">Tasks for today (Asia/Kolkata timezone)</p>
        </div>

        {(userRole === 'admin' || userRole === 'branch-manager') && (
          <div className="filter-section">
            {userRole === 'admin' && (
              <div className="filter-group">
                <label>Branch</label>
                <select value={filters.branch_id || ''} onChange={handleBranchChange}>
                  <option value="">All Branches</option>
                  {branchOptions.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {(userRole === 'admin' || userRole === 'branch-manager') && (
              <div className="filter-group">
                <label>Team</label>
                <select
                  value={getTeamSelectValue()}
                  onChange={handleTeamChange}
                  disabled={filtersLoading}
                >
                  <option value="">
                    {filtersLoading ? 'Loading Teams...' : 'All Teams'}
                  </option>
                  {visibleTeamOptions.map((team) => (
                    <option key={team.key} value={team.value}>
                      {team.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {(userRole === 'admin' || userRole === 'branch-manager') && (
              <div className="filter-group employee-filter-group">
                <label>Employee Name</label>
                <select
                  value={filters.employee_name || ''}
                  onChange={handleEmployeeChange}
                  disabled={filtersLoading}
                >
                  <option value="">
                    {filtersLoading ? 'Loading Employees...' : 'All Employees'}
                  </option>
                  {visibleEmployeeOptions.map((employee) => (
                    <option key={employee.key} value={employee.value}>
                      {employee.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        {error && (
          <motion.div
            className="error-message"
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
          >
            {error}
          </motion.div>
        )}

        {loading ? (
          <div className="loading">Loading current day tasks...</div>
        ) : tasks.length === 0 ? (
          <div className="no-data">No tasks found for today.</div>
        ) : (
          <div className="tasks-table-wrapper">
            <table className="tasks-table">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Type</th>
                  {userRole === 'admin' && <th>Branch</th>}
                  {(userRole === 'admin' || userRole === 'branch-manager') && <th>Team</th>}
                  <th>Assigned To</th>
                  <th>Status</th>
                  <th>Start Time</th>
                  <th>End Time</th>
                  <th>Time Taken</th>
                </tr>
              </thead>
              <tbody>
                {tasks.map((task) => (
                  <tr key={task.id} className="task-row">
                    <td className="task-title-cell">
                      <button
                        type="button"
                        className="task-title-link"
                        onClick={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                          openTaskDetails(task.id);
                        }}
                      >
                        {task.title || task.short_description || 'Untitled'}
                      </button>
                    </td>
                    <td>{task.task_type || '-'}</td>
                    {userRole === 'admin' && <td>{task.branch_name || '-'}</td>}
                    {(userRole === 'admin' || userRole === 'branch-manager') && <td>{task.team_name || '-'}</td>}
                    <td>{task.assigned_employee_name || 'Unassigned'}</td>
                    <td>
                      <span className={getStatusBadgeClass(task.state)}>
                        {task.state}
                      </span>
                    </td>
                    <td>{task.start_time ? formatDateTime(task.start_time) : '-'}</td>
                    <td>{task.end_time ? formatDateTime(task.end_time) : '-'}</td>
                    <td>{formatDuration(task.actual_time_taken_seconds) || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </motion.div>

      <TaskDetailsModal
        task={selectedTask}
        loading={taskDetailsLoading}
        error={taskDetailsError}
        isOpen={isTaskDetailsOpen}
        onClose={() => {
          setIsTaskDetailsOpen(false);
          setSelectedTask(null);
          setTaskDetailsError('');
        }}
        token={token}
      />
    </>
  );
};

export default CurrentDayTasks;
