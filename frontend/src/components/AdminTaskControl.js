import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useSearchParams } from 'react-router-dom';
import { handleApiError, showSuccess } from '../utils/errorHandler';
import api from '../services/api';
import { formatDate } from '../utils/dateUtils';
import CustomSelect from './CustomSelect';
import '../styles/admin.css';

const TEAM_OPTIONS = [
  'IT Team',
  'Account Team',
  'Social Media Team',
  'Inventory Team',
  'Marketing Team',
  'HR',
  'Order Processing Team',
  'Packaging Team',
  'Sales Team',
];

const STATE_OPTIONS = [
  'New',
  'In Progress',
  'On Hold',
  'Not Completed',
  'Closed'
];

const BRANCH_OPTIONS = ['Delhi', 'Haridwar', 'Hyderabad'];
const MIN_TASK_DATE = '2000-01-01';
const MAX_TASK_DATE = '2100-12-31';

const AdminTaskControl = () => {
  const [searchParams] = useSearchParams();
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedTask, setSelectedTask] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [taskDateDraft, setTaskDateDraft] = useState('');
  const [taskDateError, setTaskDateError] = useState('');

  // Filters
  const [filters, setFilters] = useState({
    search: '',
    state: '',
    branch: '',
    team: '',
    assignedTo: '',
    taskDate: '',
  });

  // Initialize filters from URL query params
  useEffect(() => {
    const filterParam = searchParams.get('filter');
    if (filterParam) {
      if (filterParam === 'assigned') {
        setFilters(prev => ({ ...prev, assignedTo: 'true' }));
      } else if (filterParam === 'in-progress') {
        setFilters(prev => ({ ...prev, state: 'In Progress' }));
      } else if (filterParam === 'completed') {
        setFilters(prev => ({ ...prev, state: 'Closed' }));
      }
    }
  }, [searchParams]);

  useEffect(() => {
    fetchTasks();
  }, [filters]);

  const fetchTasks = async () => {
    try {
      setLoading(true);
      const params = {};

      if (filters.search) params.caller = filters.search;
      if (filters.state) params.state = filters.state;
      if (filters.branch) {
        // Filter by branch_id using branch name lookup
        const branchMap = { 'Delhi': 1, 'Haridwar': 2, 'Hyderabad': 3 };
        params.branch_id = branchMap[filters.branch];
      }
      if (filters.team) params.team = filters.team;
      if (filters.assignedTo) params.assigned_to = filters.assignedTo;
      if (filters.taskDate) params.task_date = filters.taskDate;

      const response = await api.get('/tasks', { params });
      setTasks(response.data);
    } catch (err) {
      handleApiError(err, 'Failed to load tasks');
    } finally {
      setLoading(false);
    }
  };

  const handleFilterChange = (filterName, value) => {
    setFilters(prev => ({
      ...prev,
      [filterName]: value
    }));
  };

  const clearFilters = () => {
    setFilters({
      search: '',
      state: '',
      branch: '',
      team: '',
      assignedTo: '',
      taskDate: '',
    });
    setTaskDateDraft('');
    setTaskDateError('');
  };

  const hasActiveFilters = Object.values(filters).some(v => v !== '');

  const getTaskDateError = (value) => {
    if (!value) return '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return 'Please enter complete date';
    }
    if (value < MIN_TASK_DATE || value > MAX_TASK_DATE) {
      return 'Year must be between 2000 and 2100';
    }
    return '';
  };

  const clearTaskDateFilter = () => {
    setFilters(prev => (
      prev.taskDate ? { ...prev, taskDate: '' } : prev
    ));
  };

  const handleTaskDateChange = (value) => {
    setTaskDateDraft(value);

    if (!value) {
      setTaskDateError('');
      clearTaskDateFilter();
      return;
    }

    const validationError = getTaskDateError(value);
    setTaskDateError(validationError);

    if (validationError) {
      clearTaskDateFilter();
      return;
    }

    setFilters(prev => (
      prev.taskDate === value ? prev : { ...prev, taskDate: value }
    ));
  };

  const applyTaskDateFilter = () => {
    if (!taskDateDraft) {
      setTaskDateError('');
      clearTaskDateFilter();
      return;
    }

    const validationError = getTaskDateError(taskDateDraft);
    if (validationError) {
      setTaskDateError(validationError);
      clearTaskDateFilter();
      return;
    }

    setTaskDateError('');
    setFilters(prev => (
      prev.taskDate === taskDateDraft ? prev : { ...prev, taskDate: taskDateDraft }
    ));
  };

  const getTaskDisplayNumber = (task) => {
    return (
      task?.task_number ||
      task?.number ||
      task?.task_id ||
      (task?.id ? `TASK-${String(task.id).padStart(5, '0')}` : 'N/A')
    );
  };

  const openTaskModal = async (task) => {
    try {
      // Fetch enriched task details
      const response = await api.get(`/tasks/${task.id}/details`);
      setSelectedTask(response.data);
      setShowModal(true);
    } catch (err) {
      console.error('Error loading task details:', err);
      // Fallback to basic task data if enriched endpoint fails
      setSelectedTask(task);
      setShowModal(true);
    }
  };

  const closeModal = () => {
    setShowModal(false);
    setSelectedTask(null);
  };

  const handleDelete = async (taskId) => {
    if (!window.confirm('Are you sure you want to delete this task?')) return;
    try {
      await api.delete(`/tasks/${taskId}`);
      showSuccess('Task deleted', 'Success');
      fetchTasks();
    } catch (err) {
      handleApiError(err, 'Failed to delete task');
    }
  };

  const containerVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.5, ease: 'easeOut' }
    }
  };

  if (loading) {
    return (
      <motion.div
        className="admin-container admin-task-control-container"
        variants={containerVariants}
        initial="hidden"
        animate="visible"
      >
        <div className="loading">Loading tasks...</div>
      </motion.div>
    );
  }

  return (
    <motion.div
      className="admin-container admin-task-control-container"
      variants={containerVariants}
      initial="hidden"
      animate="visible"
    >
      <div className="admin-header">
        <h1 className="admin-title">⚙️ Admin Task Control</h1>
        <p className="admin-subtitle">Manage all system tasks with full administrative access</p>
      </div>

      {/* Advanced Filters */}
      <div className="filters-container">
        <div className="filters-grid">
          {/* Search */}
          <div className="filter-input-group">
            <label>Search</label>
            <input
              type="text"
              placeholder="Search by caller..."
              value={filters.search}
              onChange={e => handleFilterChange('search', e.target.value)}
              className="filter-input"
            />
          </div>

          {/* State Filter */}
          <div className="filter-input-group">
            <CustomSelect
              label="State"
              value={filters.state}
              onChange={e => handleFilterChange('state', e.target.value)}
              placeholder="All States"
              options={[
                { value: '', label: 'All States' },
                ...STATE_OPTIONS.map(state => ({ value: state, label: state }))
              ]}
            />
          </div>

          {/* Branch Filter */}
          <div className="filter-input-group">
            <CustomSelect
              label="Branch"
              value={filters.branch}
              onChange={e => handleFilterChange('branch', e.target.value)}
              placeholder="All Branches"
              options={[
                { value: '', label: 'All Branches' },
                ...BRANCH_OPTIONS.map(branch => ({ value: branch, label: branch }))
              ]}
            />
          </div>

          {/* Team Filter */}
          <div className="filter-input-group">
            <CustomSelect
              label="Team"
              value={filters.team}
              onChange={e => handleFilterChange('team', e.target.value)}
              placeholder="All Teams"
              options={[
                { value: '', label: 'All Teams' },
                ...TEAM_OPTIONS.map(team => ({ value: team, label: team }))
              ]}
            />
          </div>

          {/* Assigned To Filter */}
          <div className="filter-input-group">
            <label>Assigned To</label>
            <input
              type="text"
              placeholder="Search by assignee..."
              value={filters.assignedTo}
              onChange={e => handleFilterChange('assignedTo', e.target.value)}
              className="filter-input"
            />
          </div>

          <div className="filter-input-group">
            <label>Task Date</label>
            <input
              type="date"
              min={MIN_TASK_DATE}
              max={MAX_TASK_DATE}
              value={taskDateDraft}
              onChange={e => handleTaskDateChange(e.target.value)}
              onBlur={applyTaskDateFilter}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  applyTaskDateFilter();
                }
              }}
              className="filter-input"
            />
            {taskDateError && <small className="filter-error">{taskDateError}</small>}
          </div>

          {/* Clear Filters Button */}
          {hasActiveFilters && (
            <div className="filter-input-group">
              <button className="btn btn-secondary clear-btn" onClick={clearFilters}>
                Clear Filters
              </button>
            </div>
          )}
        </div>

        {/* Active Filters Display */}
        {hasActiveFilters && (
          <div className="active-filters">
            <span className="active-filters-label">Active Filters:</span>
            {filters.search && <span className="filter-badge">Search: {filters.search}</span>}
            {filters.state && <span className="filter-badge">State: {filters.state}</span>}
            {filters.branch && <span className="filter-badge">Branch: {filters.branch}</span>}
            {filters.team && <span className="filter-badge">Team: {filters.team}</span>}
            {filters.assignedTo && <span className="filter-badge">Assigned To: {filters.assignedTo}</span>}
            {filters.taskDate && <span className="filter-badge">Task Date: {filters.taskDate}</span>}
          </div>
        )}
      </div>

      {/* Results Count */}
      <div className="results-info">
        <span className="results-count">Showing {tasks.length} task{tasks.length !== 1 ? 's' : ''}</span>
      </div>

      {/* Tasks Table */}
      <div className="table-container">
        {tasks.length === 0 ? (
          <div className="no-results">
            <p>No tasks found matching the selected filters.</p>
            <button className="btn btn-primary" onClick={clearFilters}>
              Clear Filters
            </button>
          </div>
        ) : (
          <table className="admin-table">
            <thead>
              <tr>
                <th>Task #</th>
                <th>Caller</th>
                <th>Description</th>
                <th>Assigned To</th>
                <th>Task Date</th>
                <th>Branch</th>
                <th>Team</th>
                <th>State</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {tasks.map(task => (
                <tr key={task.id}>
                  <td className="task-number">{getTaskDisplayNumber(task)}</td>
                  <td>{task.created_by_name || task.caller || 'N/A'}</td>
                  <td className="task-description">{task.title || task.description || 'N/A'}</td>
                  <td>{task.assigned_employee_name || 'Unassigned'}</td>
                  <td>{task.task_date || formatDate(task.created_at)}</td>
                  <td className="branch-cell">
                    <span className="branch-badge">{task.branch_name || 'N/A'}</span>
                  </td>
                  <td className="team-cell">
                    <span className="team-badge">{task.team_name || 'N/A'}</span>
                  </td>
                  <td>
                    <span className={`state-badge state-${task.state?.toLowerCase().replace(/\s+/g, '-')}`}>
                      {task.state || 'N/A'}
                    </span>
                  </td>
                  <td className="actions-cell">
                    <button
                      className="btn-sm btn-info"
                      onClick={() => openTaskModal(task)}
                      title="View details"
                    >
                      View
                    </button>
                    <button
                      className="btn-sm btn-danger-dark"
                      onClick={() => handleDelete(task.id)}
                      title="Delete task"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Task Details Modal */}
      {showModal && selectedTask && (
        <div className="modal-overlay" onClick={closeModal}>
          <motion.div
            className="modal-content"
            onClick={e => e.stopPropagation()}
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.3 }}
          >
            <div className="modal-header">
              <h2>Task Details - {getTaskDisplayNumber(selectedTask)}</h2>
              <button className="modal-close" onClick={closeModal}>[X]</button>
            </div>

            <div className="modal-body">
              {/* Task Title */}
              <div className="form-group">
                <label>Task Title</label>
                <p>{selectedTask.title || selectedTask.short_description || 'Untitled Task'}</p>
              </div>

              {/* Short Description */}
              {selectedTask.short_description && (
                <div className="form-group">
                  <label>Short Description</label>
                  <p>{selectedTask.short_description}</p>
                </div>
              )}

              {/* Full Description */}
              {selectedTask.description && (
                <div className="form-group">
                  <label>Description</label>
                  <p>{selectedTask.description}</p>
                </div>
              )}

              <div className="task-info-grid">
                <div>
                  <label>Caller</label>
                  <p>{selectedTask.caller_name || selectedTask.caller || 'Unknown'}</p>
                </div>
                <div>
                  <label>Branch</label>
                  <p>{selectedTask.branch_name || 'N/A'}</p>
                </div>
                <div>
                  <label>Team</label>
                  <p>{selectedTask.team_name || 'N/A'}</p>
                </div>
                <div>
                  <label>Assigned To</label>
                  <p>{selectedTask.assigned_employee_name || 'Unassigned'}</p>
                </div>
                <div>
                  <label>Task Type</label>
                  <p>{selectedTask.task_type || 'N/A'}</p>
                </div>
                <div>
                  <label>Task Date</label>
                  <p>{selectedTask.task_date || 'N/A'}</p>
                </div>
                <div>
                  <label>Status</label>
                  <span className={`status-badge status-${(selectedTask.status || selectedTask.state || '').toLowerCase().replace(/\s+/g, '-')}`}>
                    {selectedTask.status || selectedTask.state || 'N/A'}
                  </span>
                </div>
                <div>
                  <label>Start Time</label>
                  <p>{selectedTask.start_time ? formatDate(selectedTask.start_time) : 'N/A'}</p>
                </div>
                <div>
                  <label>End Time</label>
                  <p>{selectedTask.end_time ? formatDate(selectedTask.end_time) : 'N/A'}</p>
                </div>
                <div>
                  <label>Time Taken</label>
                  <p>{selectedTask.actual_time_taken_seconds ? `${Math.round(selectedTask.actual_time_taken_seconds / 60)} min` : 'N/A'}</p>
                </div>
                <div>
                  <label>Created At</label>
                  <p>{formatDate(selectedTask.created_at)}</p>
                </div>
              </div>

              {selectedTask.completion_remark && (
                <div className="form-group">
                  <label>Employee Completion Remark</label>
                  <p>{selectedTask.completion_remark}</p>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </motion.div>
  );
};

export default AdminTaskControl;
