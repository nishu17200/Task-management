import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { taskService } from '../services/api';
import { formatDate } from '../utils/dateUtils';
import CustomSelect from './CustomSelect';

const getErrorMessage = (error) => {
  console.error('Full error:', error);
  const detail = error?.response?.data?.detail;
  if (Array.isArray(detail)) return detail.map(e => e.msg).join(", ");
  if (typeof detail === "object" && detail !== null) return detail.msg || JSON.stringify(detail);
  if (typeof detail === "string") return detail;
  return error?.message || "Something went wrong";
};

function TaskSend() {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState('');

  useEffect(() => {
    fetchTasksSend();
  }, [filter]);

  const fetchTasksSend = async () => {
    try {
      setLoading(true);
      setError(null);
      const params = filter ? { state: filter } : {};
      const response = await taskService.getTasksSent(params);
      setTasks(response.data);
    } catch (err) {
      const errorMessage = getErrorMessage(err);
      setError(errorMessage);
      setTasks([]);
    } finally {
      setLoading(false);
    }
  };


  const getStateBadgeClass = (state) => {
    const classMap = {
      New: 'badge-new',
      'In Progress': 'badge-in-progress',
      'On Hold': 'badge-on-hold',
      Resolved: 'badge-resolved',
      Closed: 'badge-closed',
      Canceled: 'badge-closed',
    };
    return classMap[state] || 'badge-new';
  };

  const getPriorityBadgeClass = (priority) => {
    return `badge-${priority.toLowerCase()}`;
  };

  return (
    <motion.div
      className="card"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
    >
      <div className="card-header">
        <h2 className="card-title">📤 Task Send</h2>
        <Link to="/tasks/create" className="btn btn-primary">
          ✨ Create Task
        </Link>
      </div>

      {error && (
        <motion.div
          className="alert alert-error"
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
        >
          ❌ {error}
        </motion.div>
      )}

      <motion.div
        className="search-filter"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.2 }}
      >
        <div className="filter-group">
          <CustomSelect
            label="Filter by Status:"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="All Statuses"
            options={[
              { value: '', label: 'All Statuses' },
              { value: 'New', label: 'New' },
              { value: 'In Progress', label: 'In Progress' },
              { value: 'Resolved', label: 'Resolved' },
              { value: 'Closed', label: 'Closed' },
              { value: 'Canceled', label: 'Canceled' },
              { value: 'On Hold', label: 'On Hold' },
            ]}
          />
        </div>
      </motion.div>

      {loading ? (
        <div className="loading">
          <div className="spinner"></div>
          <p>Loading tasks...</p>
        </div>
      ) : tasks.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">📭</div>
          <div className="empty-state-title">No tasks found</div>
          <div className="empty-state-text">Create a new task to get started</div>
          <Link to="/tasks/create" className="btn btn-primary">
            ✨ Create Task
          </Link>
        </div>
      ) : (
        <div className="table-wrapper">
          <motion.table
            className="table"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.3 }}
          >
            <thead>
              <tr>
                <th>Number</th>
                <th>Summary</th>
                <th>Caller</th>
                <th>State</th>
                <th>Priority</th>
                <th>Assigned To</th>
                <th>Created</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {tasks.map((task, idx) => (
                <motion.tr
                  key={task.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.3 + idx * 0.05 }}
                  whileHover={{ scale: 1.01 }}
                >
                  <td>
                    <Link
                      to={`/tasks/${task.id}`}
                      style={{ color: 'var(--gradient-orange)', textDecoration: 'none', fontWeight: '600' }}
                    >
                      {task.task_number}
                    </Link>
                  </td>
                  <td>{task.short_description.substring(0, 50)}...</td>
                  <td>{task.caller}</td>
                  <td>
                    <span className={`badge ${getStateBadgeClass(task.state)}`}>{task.state}</span>
                  </td>
                  <td>
                    <span className={`badge ${getPriorityBadgeClass(task.priority)}`}>{task.priority}</span>
                  </td>
                  <td>{task.assigned_to || '-'}</td>
                  <td>{formatDate(task.created_at)}</td>
                  <td>
                    <motion.div
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                    >
                      <Link to={`/tasks/${task.id}`} className="btn btn-primary btn-sm">
                        View
                      </Link>
                    </motion.div>
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </motion.table>
        </div>
      )}
    </motion.div>
  );
}

export default TaskSend;
