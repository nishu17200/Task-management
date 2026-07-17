import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { normalizeRole } from '../utils/roleHelper';
import { formatDate, formatDateTime, formatDuration } from '../utils/dateUtils';
import '../styles/assign-task.css';

const AssignMyTask = () => {
  const { user, token } = useAuth();
  const [userInfo, setUserInfo] = useState({
    branch_name: 'N/A',
    team_name: 'N/A',
  });
  const [myTasks, setMyTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [actingTaskId, setActingTaskId] = useState(null);
  const [error, setError] = useState(null);
  const [successMessage, setSuccessMessage] = useState('');
  const [completionModalTask, setCompletionModalTask] = useState(null);
  const [completionRemark, setCompletionRemark] = useState('');
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    scheduled_date: '',
  });

  const getTodayDate = () => {
    const now = new Date();
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const parts = formatter.formatToParts(now);
    const year = parts.find(part => part.type === 'year').value;
    const month = parts.find(part => part.type === 'month').value;
    const day = parts.find(part => part.type === 'day').value;
    return `${year}-${month}-${day}`;
  };

  const fetchUserInfo = useCallback(async () => {
    const response = await fetch('http://localhost:8000/api/users/me', {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!response.ok) {
      throw new Error('Failed to load team lead details');
    }

    const data = await response.json();
    setUserInfo({
      branch_name: data.branch_name || 'N/A',
      team_name: data.team_name || 'N/A',
    });
  }, [token]);

  const fetchMyAssignedTasks = useCallback(async () => {
    const response = await fetch('http://localhost:8000/api/tasks/my-tasks', {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!response.ok) {
      throw new Error('Failed to load your assigned tasks');
    }

    const data = await response.json();
    const taskList = Array.isArray(data) ? data : [];
    setMyTasks(taskList);
  }, [token]);

  const fetchPageData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      await Promise.all([fetchUserInfo(), fetchMyAssignedTasks()]);
    } catch (err) {
      setError(err.message || 'Failed to load page data');
    } finally {
      setLoading(false);
    }
  }, [fetchMyAssignedTasks, fetchUserInfo]);

  useEffect(() => {
    setFormData(prev => ({
      ...prev,
      scheduled_date: prev.scheduled_date || getTodayDate(),
    }));
    fetchPageData();
  }, [fetchPageData]);

  useEffect(() => {
    if (!token) return undefined;

    const interval = setInterval(() => {
      fetchMyAssignedTasks().catch((err) => {
        setError(err.message || 'Failed to refresh your assigned tasks');
      });
    }, 15000);
    return () => clearInterval(interval);
  }, [fetchMyAssignedTasks, token]);

  const handleInputChange = (event) => {
    const { name, value } = event.target;
    setFormData(prev => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccessMessage('');

    try {
      if (!formData.title.trim()) {
        throw new Error('Task title is required');
      }

      if (!formData.description.trim()) {
        throw new Error('Description is required');
      }

      if (!formData.scheduled_date) {
        throw new Error('Task date is required');
      }

      const response = await fetch('http://localhost:8000/api/tasks/assign', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: formData.title.trim(),
          description: formData.description.trim(),
          assigned_to_id: Number(user.id),
          scheduled_date: `${formData.scheduled_date}T00:00:00Z`,
          task_type: 'SELF',
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.detail || 'Failed to assign task to yourself');
      }

      setSuccessMessage('Task assigned to yourself successfully');
      setFormData({
        title: '',
        description: '',
        scheduled_date: getTodayDate(),
      });
      await fetchMyAssignedTasks();
      setTimeout(() => setSuccessMessage(''), 3000);
    } catch (err) {
      setError(err.message || 'Failed to assign task to yourself');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartTask = async (taskId) => {
    setActingTaskId(taskId);
    setError(null);
    setSuccessMessage('');

    try {
      const response = await fetch(`http://localhost:8000/api/tasks/${taskId}/start`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({}),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.detail || 'Failed to start task');
      }

      setSuccessMessage('Task started. Other in-progress tasks were moved to hold automatically.');
      await fetchMyAssignedTasks();
      setTimeout(() => setSuccessMessage(''), 3000);
    } catch (err) {
      setError(err.message || 'Failed to start task');
    } finally {
      setActingTaskId(null);
    }
  };

  const handleHoldTask = async (taskId) => {
    setActingTaskId(taskId);
    setError(null);
    setSuccessMessage('');

    try {
      const response = await fetch(`http://localhost:8000/api/tasks/${taskId}/hold`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({}),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.detail || 'Failed to hold task');
      }

      setSuccessMessage('Task moved to hold successfully.');
      await fetchMyAssignedTasks();
      setTimeout(() => setSuccessMessage(''), 3000);
    } catch (err) {
      setError(err.message || 'Failed to hold task');
    } finally {
      setActingTaskId(null);
    }
  };

  const openCompletionModal = (task) => {
    setCompletionModalTask(task);
    setCompletionRemark('');
    setError(null);
    setSuccessMessage('');
  };

  const closeCompletionModal = () => {
    if (actingTaskId) return;
    setCompletionModalTask(null);
    setCompletionRemark('');
  };

  const handleCompleteTask = async (taskId, remark) => {
    const trimmedRemark = remark.trim();
    if (!trimmedRemark) {
      setError('Please add a completion remark before completing the task.');
      return;
    }

    setActingTaskId(taskId);
    setError(null);
    setSuccessMessage('');

    try {
      const response = await fetch(`http://localhost:8000/api/tasks/${taskId}/complete`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ completion_remark: trimmedRemark }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.detail || 'Failed to complete task');
      }

      setSuccessMessage('Task completed successfully.');
      setCompletionModalTask(null);
      setCompletionRemark('');
      await fetchMyAssignedTasks();
      setTimeout(() => setSuccessMessage(''), 3000);
    } catch (err) {
      setError(err.message || 'Failed to complete task');
    } finally {
      setActingTaskId(null);
    }
  };

  const getStatusBadgeClass = (status) => {
    const classMap = {
      New: 'new',
      'In Progress': 'in-progress',
      'On Hold': 'on-hold',
      Closed: 'closed',
      Resolved: 'resolved',
      Canceled: 'canceled',
    };
    return classMap[status] || 'new';
  };

  const renderTaskActions = (task) => {
    const isActing = actingTaskId === task.id;

    if (task.state === 'New' || task.state === 'On Hold') {
      return (
        <motion.button
          type="button"
          className="btn-action btn-start"
          onClick={() => handleStartTask(task.id)}
          disabled={isActing}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
        >
          {isActing ? '...' : task.state === 'On Hold' ? 'Resume' : 'Start'}
        </motion.button>
      );
    }

    if (task.state === 'In Progress') {
      return (
        <>
          <motion.button
            type="button"
            className="btn-action btn-hold"
            onClick={() => handleHoldTask(task.id)}
            disabled={isActing}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
          >
            {isActing ? '...' : 'Hold'}
          </motion.button>
          <motion.button
            type="button"
            className="btn-action btn-complete"
            onClick={() => openCompletionModal(task)}
            disabled={isActing}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
          >
            {isActing ? '...' : 'Complete'}
          </motion.button>
        </>
      );
    }

    if (task.state === 'Closed') {
      return <span className="completed-label">Completed</span>;
    }

    return <span className="no-action-label">No action</span>;
  };

  const normalizedRole = normalizeRole(user?.role);
  if (normalizedRole !== 'TEAM_LEAD') {
    return (
      <motion.div className="assign-task-container" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
        <div className="access-denied">
          <h2>Access Denied</h2>
          <p>Only Team Leads can assign tasks to themselves.</p>
        </div>
      </motion.div>
    );
  }

  if (loading) {
    return (
      <motion.div className="assign-task-container" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
        <div className="loading">Loading...</div>
      </motion.div>
    );
  }

  return (
    <motion.div
      className="assign-task-container"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
    >
      <div className="assign-task-header">
        <h1>Assign My Task</h1>
        <p>Create a task assigned directly to yourself</p>
      </div>

      {successMessage && (
        <motion.div className="success-message" initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }}>
          {successMessage}
        </motion.div>
      )}

      {error && (
        <motion.div className="error-message" initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }}>
          {error}
        </motion.div>
      )}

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
              <label htmlFor="self-completion-remark">
                Completion Remark <span>*</span>
              </label>
              <textarea
                id="self-completion-remark"
                value={completionRemark}
                onChange={(event) => setCompletionRemark(event.target.value)}
                placeholder="Write completion details or mention any issue you faced."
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

      <div className="assign-task-content">
        <motion.div
          className="assign-form-section"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
        >
          <h2>Create Self Assignment</h2>

          <form onSubmit={handleSubmit}>
            <div className="assign-context-grid">
              <div className="form-group">
                <label htmlFor="selfBranch">Branch</label>
                <input id="selfBranch" type="text" value={userInfo.branch_name} readOnly className="read-only" />
              </div>

              <div className="form-group">
                <label htmlFor="selfTeam">Team</label>
                <input id="selfTeam" type="text" value={userInfo.team_name} readOnly className="read-only" />
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="selfAssignee">Assigned To</label>
              <input id="selfAssignee" type="text" value={user?.full_name || 'You'} readOnly className="read-only" />
            </div>

            <div className="form-group">
              <label htmlFor="selfTaskDate">Task Date *</label>
              <input
                id="selfTaskDate"
                name="scheduled_date"
                type="date"
                value={formData.scheduled_date}
                onChange={handleInputChange}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="selfTaskTitle">Task Title *</label>
              <input
                id="selfTaskTitle"
                name="title"
                type="text"
                value={formData.title}
                onChange={handleInputChange}
                placeholder="Enter task title"
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="selfTaskDescription">Description *</label>
              <textarea
                id="selfTaskDescription"
                name="description"
                value={formData.description}
                onChange={handleInputChange}
                placeholder="Enter task description"
                rows={4}
                required
              />
            </div>

            <motion.button
              type="submit"
              className="btn-submit"
              disabled={submitting}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              {submitting ? 'Assigning...' : 'Assign To Myself'}
            </motion.button>
          </form>
        </motion.div>

        <motion.div
          className="team-tasks-section"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
        >
          <h2>My Assigned Tasks</h2>
          {myTasks.length === 0 ? (
            <div className="no-tasks">
              <p>No tasks assigned to you for today</p>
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
                    <th>Created Date</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {myTasks.map((task) => (
                    <motion.tr key={task.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }}>
                      <td>{task.title || 'N/A'}</td>
                      <td className="description-cell">{task.description}</td>
                      <td>
                        <span className={`status-badge ${getStatusBadgeClass(task.state)}`}>
                          {task.state}
                        </span>
                      </td>
                      <td className="time-cell">{formatDateTime(task.start_time)}</td>
                      <td className="time-cell">{formatDateTime(task.end_time)}</td>
                      <td className="duration-cell">{formatDuration(task.actual_time_taken_seconds)}</td>
                      <td>{formatDate(task.created_at)}</td>
                      <td className="actions-cell">{renderTaskActions(task)}</td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </motion.div>
      </div>
    </motion.div>
  );
};

export default AssignMyTask;
