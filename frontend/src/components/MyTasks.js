import React, { useState, useCallback, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Eye } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { normalizeRole } from '../utils/roleHelper';
import { formatDateTime } from '../utils/dateUtils';
import TaskDetailsModal from './TaskDetailsModal';
import '../styles/my-tasks.css';

const MyTasks = () => {
  const { user, token } = useAuth();
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actingTaskId, setActingTaskId] = useState(null);
  const [error, setError] = useState(null);
  const [successMessage, setSuccessMessage] = useState('');
  const [completionModalTask, setCompletionModalTask] = useState(null);
  const [completionRemark, setCompletionRemark] = useState('');
  const [selectedTask, setSelectedTask] = useState(null);
  const [isTaskDetailsOpen, setIsTaskDetailsOpen] = useState(false);
  const [taskDetailsLoading, setTaskDetailsLoading] = useState(false);
  const [taskDetailsError, setTaskDetailsError] = useState('');

  const normalizedRole = normalizeRole(user?.role);
  const canViewMyTasks = normalizedRole === 'EMPLOYEE' || normalizedRole === 'TEAM_LEAD';

  const fetchMyTasks = useCallback(async () => {
    if (!token || !canViewMyTasks) {
      setTasks([]);
      setLoading(false);
      return;
    }

    try {
      const response = await fetch('http://localhost:8000/api/tasks/my-tasks', {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to fetch my tasks');
      }

      const data = await response.json();
      setTasks(data || []);
      setError(null);
    } catch (err) {
      setError(err.message || 'Failed to load tasks');
      console.error('Error fetching tasks:', err);
    } finally {
      setLoading(false);
    }
  }, [token, canViewMyTasks]);

  useEffect(() => {
    fetchMyTasks();
    // Refresh every 5 seconds for real-time updates
    const interval = setInterval(fetchMyTasks, 5000);
    return () => clearInterval(interval);
  }, [fetchMyTasks]);

  const handleStartTask = async (taskId) => {
    setActingTaskId(taskId);
    setError(null);

    try {
      const response = await fetch(`http://localhost:8000/api/tasks/${taskId}/start`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({}),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || 'Failed to start task');
      }

      setSuccessMessage('Task started. Other in-progress tasks were moved to hold automatically.');
      setTimeout(() => setSuccessMessage(''), 3000);
      await fetchMyTasks();
    } catch (err) {
      setError(err.message || 'Failed to start task');
      console.error('Error starting task:', err);
    } finally {
      setActingTaskId(null);
    }
  };

  const handleHoldTask = async (taskId) => {
    setActingTaskId(taskId);
    setError(null);

    try {
      const response = await fetch(`http://localhost:8000/api/tasks/${taskId}/hold`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({}),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || 'Failed to hold task');
      }

      setSuccessMessage('Task moved to hold successfully!');
      setTimeout(() => setSuccessMessage(''), 3000);
      await fetchMyTasks();
    } catch (err) {
      setError(err.message || 'Failed to hold task');
      console.error('Error holding task:', err);
    } finally {
      setActingTaskId(null);
    }
  };

  const openCompletionModal = (task) => {
    setCompletionModalTask(task);
    setCompletionRemark('');
    setError(null);
  };

  const closeCompletionModal = () => {
    if (actingTaskId) return;
    setCompletionModalTask(null);
    setCompletionRemark('');
  };

  const openTaskDetails = async (taskId) => {
    setSelectedTask(null);
    setTaskDetailsError('');
    setTaskDetailsLoading(true);
    setIsTaskDetailsOpen(true);

    try {
      const response = await fetch(`http://localhost:8000/api/tasks/${taskId}/details`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.detail || 'Failed to load task details');
      }

      setSelectedTask(data);
    } catch (err) {
      setTaskDetailsError(err.message || 'Failed to load task details');
      console.error('Error fetching task details:', err);
    } finally {
      setTaskDetailsLoading(false);
    }
  };

  const closeTaskDetails = () => {
    setIsTaskDetailsOpen(false);
    setSelectedTask(null);
    setTaskDetailsError('');
  };

  const handleCompleteTask = async (taskId, remark) => {
    const trimmedRemark = remark.trim();
    if (!trimmedRemark) {
      setError('Please add a completion remark before completing the task.');
      return;
    }

    setActingTaskId(taskId);
    setError(null);

    try {
      const response = await fetch(`http://localhost:8000/api/tasks/${taskId}/complete`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({ completion_remark: trimmedRemark }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || 'Failed to complete task');
      }

      setSuccessMessage('Task completed successfully!');
      setTimeout(() => setSuccessMessage(''), 3000);
      setCompletionModalTask(null);
      setCompletionRemark('');
      await fetchMyTasks();
    } catch (err) {
      setError(err.message || 'Failed to complete task');
      console.error('Error completing task:', err);
    } finally {
      setActingTaskId(null);
    }
  };

  const formatStatus = (status) => {
    const statusMap = {
      'New': '🆕 Assigned',
      'In Progress': '⚙️ In Progress',
      'On Hold': 'On Hold',
      'Closed': '✅ Completed',
    };
    return statusMap[status] || status;
  };

  const formatDuration = (seconds) => {
    if (!seconds || seconds === 0) return 'N/A';
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);

    if (hours === 0) {
      return `${minutes}m`;
    } else if (minutes === 0) {
      return `${hours}h`;
    } else {
      return `${hours}h ${minutes}m`;
    }
  };

  const getStatusBadgeClass = (status) => {
    const classMap = {
      'New': 'assigned',
      'In Progress': 'in-progress',
      'On Hold': 'on-hold',
      'Closed': 'completed',
    };
    return classMap[status] || 'default';
  };

  if (loading) {
    return (
      <motion.div
        className="my-tasks-container"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.5 }}
      >
        <div className="loading">Loading your tasks...</div>
      </motion.div>
    );
  }

  if (!canViewMyTasks) {
    return (
      <motion.div
        className="my-tasks-container"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.5 }}
      >
        <div className="access-denied">
          <h2>Access Denied</h2>
          <p>Only employees and team leads can view my tasks.</p>
        </div>
      </motion.div>
    );
  }

  const taskSummary = tasks.reduce(
    (summary, task) => {
      const state = task.state || 'New';
      summary.total += 1;

      if (state === 'New') summary.assigned += 1;
      if (state === 'In Progress') summary.inProgress += 1;
      if (state === 'On Hold') summary.onHold += 1;
      if (state === 'Closed') summary.completed += 1;

      return summary;
    },
    {
      total: 0,
      assigned: 0,
      inProgress: 0,
      onHold: 0,
      completed: 0,
    }
  );

  const summaryCards = [
    { label: 'Total Tasks', value: taskSummary.total, tone: 'total' },
    { label: 'New', value: taskSummary.assigned, tone: 'assigned' },
    { label: 'In Progress', value: taskSummary.inProgress, tone: 'in-progress' },
    { label: 'On Hold', value: taskSummary.onHold, tone: 'on-hold' },
    { label: 'Completed', value: taskSummary.completed, tone: 'completed' },
  ];

  return (
    <motion.div
      className="my-tasks-container"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
    >
      <div className="my-tasks-header">
        <h1>📋 My Tasks</h1>
        <p>Your assigned tasks</p>
      </div>

      {successMessage && (
        <motion.div
          className="success-message"
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -20 }}
        >
          ✅ {successMessage}
        </motion.div>
      )}

      {error && (
        <motion.div
          className="error-message"
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -20 }}
        >
          ⚠️ {error}
        </motion.div>
      )}

      <div className="my-tasks-dashboard-grid">
        {summaryCards.map((card, index) => (
          <motion.div
            key={card.label}
            className={`my-tasks-dashboard-card ${card.tone}`}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 * index, duration: 0.25 }}
          >
            <span className="my-tasks-dashboard-label">{card.label}</span>
            <strong className="my-tasks-dashboard-value">{card.value}</strong>
          </motion.div>
        ))}
      </div>

      {completionModalTask && (
        <div className="completion-modal-backdrop" onClick={closeCompletionModal}>
          <motion.form
            className="completion-modal"
            onClick={(event) => event.stopPropagation()}
            onSubmit={(event) => {
              event.preventDefault();
              handleCompleteTask(completionModalTask.id, completionRemark);
            }}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
          >
            <div className="completion-modal-header">
              <h2>Complete Task</h2>
              <button
                type="button"
                className="completion-modal-close"
                onClick={closeCompletionModal}
                disabled={actingTaskId === completionModalTask.id}
                aria-label="Close completion remark modal"
              >
                x
              </button>
            </div>
            <div className="completion-modal-body">
              <p className="completion-task-title">{completionModalTask.title}</p>
              <label htmlFor="completion-remark">
                Completion Remark <span>*</span>
              </label>
              <textarea
                id="completion-remark"
                value={completionRemark}
                onChange={(event) => setCompletionRemark(event.target.value)}
                placeholder="Write whether the task was completed smoothly, or mention any problem you faced while solving it."
                rows={5}
                maxLength={1000}
                required
                autoFocus
              />
              <div className="completion-remark-footer">
                <span>{completionRemark.trim().length}/1000</span>
              </div>
            </div>
            <div className="completion-modal-actions">
              <button
                type="button"
                className="btn-action btn-cancel"
                onClick={closeCompletionModal}
                disabled={actingTaskId === completionModalTask.id}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn-action btn-complete"
                disabled={actingTaskId === completionModalTask.id || !completionRemark.trim()}
              >
                {actingTaskId === completionModalTask.id ? 'Completing...' : 'Complete Task'}
              </button>
            </div>
          </motion.form>
        </div>
      )}

      <div className="my-tasks-content">
        {tasks.length === 0 ? (
          <div className="no-tasks">
            <p>No tasks assigned to you yet</p>
          </div>
        ) : (
          <div className="tasks-table-wrapper">
            <table className="tasks-table">
              <thead>
                <tr>
                  <th>Task Title</th>
                  <th>Description</th>
                  <th>Status</th>
                  <th>Start Time</th>
                  <th>End Time</th>
                  <th>Time Taken</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {tasks.map(task => (
                  <motion.tr
                    key={task.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.3 }}
                    className={`task-row ${getStatusBadgeClass(task.state)}`}
                  >
                    <td className="task-title">{task.title}</td>
                    <td className="description-cell">{task.description}</td>
                    <td>
                      <span className={`status-badge ${getStatusBadgeClass(task.state)}`}>
                        {formatStatus(task.state)}
                      </span>
                    </td>
                    <td className="time-cell">{formatDateTime(task.start_time)}</td>
                    <td className="time-cell">{formatDateTime(task.end_time)}</td>
                    <td className="duration-cell">{formatDuration(task.actual_time_taken_seconds)}</td>
                    <td className="actions-cell">
                      <motion.button
                        className="btn-action btn-view"
                        onClick={() => openTaskDetails(task.id)}
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        title="View task details"
                      >
                        <Eye size={15} />
                        View
                      </motion.button>
                      {task.state === 'On Hold' && (
                        <motion.button
                          className="btn-action btn-start"
                          onClick={() => handleStartTask(task.id)}
                          disabled={actingTaskId === task.id}
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          title="Resume this task"
                        >
                          {actingTaskId === task.id ? '...' : 'Resume'}
                        </motion.button>
                      )}
                      {task.state === 'New' && (
                        <motion.button
                          className="btn-action btn-start"
                          onClick={() => handleStartTask(task.id)}
                          disabled={actingTaskId === task.id}
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          title="Start this task"
                        >
                          {actingTaskId === task.id ? '⏳' : '▶️ Start'}
                        </motion.button>
                      )}
                      {task.state === 'In Progress' && (
                        <motion.button
                          className="btn-action btn-hold"
                          onClick={() => handleHoldTask(task.id)}
                          disabled={actingTaskId === task.id}
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          title="Move this task to hold"
                        >
                          {actingTaskId === task.id ? '...' : 'Hold'}
                        </motion.button>
                      )}
                      {task.state === 'In Progress' && (
                        <motion.button
                          className="btn-action btn-complete"
                          onClick={() => openCompletionModal(task)}
                          disabled={actingTaskId === task.id}
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          title="Complete this task"
                        >
                          {actingTaskId === task.id ? '⏳' : '✅ Complete'}
                        </motion.button>
                      )}
                      {task.state === 'Closed' && (
                        <span className="completed-label">✓ Completed</span>
                      )}
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <TaskDetailsModal
        isOpen={isTaskDetailsOpen}
        task={selectedTask}
        loading={taskDetailsLoading}
        error={taskDetailsError}
        onClose={closeTaskDetails}
        token={token}
        notice="This is a read-only view. Use My Tasks actions to start, hold, or complete this task."
      />
    </motion.div>
  );
};

export default MyTasks;
