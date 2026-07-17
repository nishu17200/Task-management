import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import TaskDetailsModal from './TaskDetailsModal';
import { formatDateTime } from '../utils/dateUtils';
import '../styles/analysis.css';

const BranchTasks = () => {
  const { token } = useAuth();
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedTask, setSelectedTask] = useState(null);
  const [taskDetailsLoading, setTaskDetailsLoading] = useState(false);
  const [taskDetailsError, setTaskDetailsError] = useState(null);
  const [isTaskDetailsOpen, setIsTaskDetailsOpen] = useState(false);

  // Format seconds to readable duration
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

  useEffect(() => {
    fetchBranchTasks();
  }, []);

  const fetchBranchTasks = async () => {
    try {
      const response = await fetch('http://localhost:8000/api/dashboard/current-tasks?page=1&page_size=1000', {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to fetch branch tasks');
      }

      const data = await response.json();
      setTasks(data.items || []);
      setError(null);
    } catch (err) {
      setError(err.message || 'Failed to load branch tasks');
      console.error('Error fetching branch tasks:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleTaskTitleClick = async (task) => {
    setIsTaskDetailsOpen(true);
    setTaskDetailsLoading(true);
    setTaskDetailsError(null);
    setSelectedTask(task);

    try {
      const response = await fetch(`http://localhost:8000/api/branch-manager/tasks/${task.id}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        if (response.status === 403) {
          throw new Error('You do not have permission to view this task');
        } else if (response.status === 404) {
          throw new Error('Task not found');
        } else {
          throw new Error('Failed to fetch task details');
        }
      }

      const taskDetails = await response.json();
      setSelectedTask(taskDetails);
    } catch (err) {
      setTaskDetailsError(err.message || 'Failed to load task details');
      console.error('Error fetching task details:', err);
    } finally {
      setTaskDetailsLoading(false);
    }
  };

  const handleCloseTaskDetails = () => {
    setIsTaskDetailsOpen(false);
    setSelectedTask(null);
    setTaskDetailsError(null);
  };

  if (loading) {
    return (
      <motion.div
        className="analysis-container"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.5 }}
      >
        <div className="loading">Loading branch tasks...</div>
      </motion.div>
    );
  }

  if (error) {
    return (
      <motion.div
        className="analysis-container"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.5 }}
      >
        <div className="error-message">{error}</div>
      </motion.div>
    );
  }

  return (
    <motion.div
      className="analysis-container"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
    >
      <div className="analysis-header">
        <h1>📋 Branch Tasks</h1>
        <p>Current day tasks assigned to your branch</p>
      </div>

      {tasks.length === 0 ? (
        <div className="no-data">
          <p>No branch tasks found for today</p>
        </div>
      ) : (
        <div className="tasks-table-wrapper">
          <table className="tasks-table">
            <thead>
              <tr>
                <th>Task Title</th>
                <th>Description</th>
                <th>Team</th>
                <th>Assigned Employee</th>
                <th>Status</th>
                <th>Start Time</th>
                <th>End Time</th>
                <th>Actual Time Taken</th>
              </tr>
            </thead>
            <tbody>
              {tasks.map((task) => (
                <tr key={task.id}>
                  <td className="task-title">
                    <button
                      className="task-title-button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleTaskTitleClick(task);
                      }}
                    >
                      {task.title || 'N/A'}
                    </button>
                  </td>
                  <td className="task-description">{task.description || 'N/A'}</td>
                  <td className="task-team">{task.team_name || 'N/A'}</td>
                  <td className="task-assigned">{task.assigned_employee_name || 'Unassigned'}</td>
                  <td className={`task-status status-${(task.state || '').toLowerCase().replace(/\s+/g, '-')}`}>
                    {task.state || 'N/A'}
                  </td>
                  <td className="task-start-time">
                    {task.start_time ? formatDateTime(task.start_time) : 'N/A'}
                  </td>
                  <td className="task-end-time">
                    {task.end_time ? formatDateTime(task.end_time) : 'N/A'}
                  </td>
                  <td className="task-time-taken">
                    {task.actual_time_taken_seconds ? formatDuration(task.actual_time_taken_seconds) : 'N/A'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Task Details Modal */}
      <TaskDetailsModal
        isOpen={isTaskDetailsOpen}
        task={selectedTask}
        loading={taskDetailsLoading}
        error={taskDetailsError}
        onClose={handleCloseTaskDetails}
        token={token}
      />
    </motion.div>
  );
};

export default BranchTasks;
