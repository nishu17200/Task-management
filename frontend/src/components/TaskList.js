import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { taskService } from '../services/api';
import { formatDate } from '../utils/dateUtils';
import SelectDropdown from './SelectDropdown';

const TaskList = () => {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filters, setFilters] = useState({
    state: '',
    priority: '',
    category: '',
    assignment_group: '',
  });
  const [searchTerm, setSearchTerm] = useState('');

  const fetchTasks = async () => {
    try {
      setLoading(true);
      setError(null);
      console.log('Fetching tasks from API...');
      const params = Object.keys(filters).reduce((acc, key) => {
        if (filters[key]) acc[key] = filters[key];
        return acc;
      }, {});
      const response = await taskService.getTasks(params);
      console.log('Tasks API response:', response.data);
      setTasks(response.data || []);
    } catch (err) {
      const errorMsg = `Failed to fetch tasks: ${err.response?.data?.detail || err.message || 'Unknown error'}`;
      setError(errorMsg);
      console.error('TaskList error:', err);
      setTasks([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/exhaustive-deps
    fetchTasks();
  }, [filters]);

  const handleFilterChange = (e) => {
    const { name, value } = e.target;
    setFilters({ ...filters, [name]: value });
  };

  const handleApplyFilters = () => {
    fetchTasks();
  };

  const handleSearch = async (e) => {
    const value = e.target.value;
    setSearchTerm(value);

    if (value.length >= 2) {
      try {
        console.log('Searching tasks:', value);
        const response = await taskService.searchTasks(value);
        console.log('Search response:', response.data);
        setTasks(response.data || []);
        setError(null);
      } catch (err) {
        console.error('Search error:', err);
        setError(`Search failed: ${err.message}`);
      }
    } else if (value.length === 0) {
      setError(null);
      fetchTasks();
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

  if (loading) {
    return (
      <div className="loading">
        <div className="spinner"></div>
        <p>Loading Tasks...</p>
      </div>
    );
  }

  return (
    <motion.div
      className="card"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
    >
      <div className="card-header">
        <h2 className="card-title">📋 Task Management</h2>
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
          {error}
        </motion.div>
      )}

      {/* Search and Filters */}
      <motion.div
        className="search-filter"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.2 }}
      >
        <div className="search-box">
          <input
            type="text"
            placeholder="🔍 Search by number, caller, or description..."
            value={searchTerm}
            onChange={handleSearch}
          />
        </div>
        <SelectDropdown
          name="state"
          value={filters.state}
          onChange={handleFilterChange}
          options={['', 'New', 'In Progress', 'On Hold', 'Resolved', 'Closed', 'Canceled']}
          placeholder="All States"
        />

        <SelectDropdown
          name="priority"
          value={filters.priority}
          onChange={handleFilterChange}
          options={['', 'P1', 'P2', 'P3', 'P4']}
          placeholder="All Priorities"
        />

        <motion.button
          className="btn btn-secondary btn-sm"
          onClick={handleApplyFilters}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
        >
          Apply Filters
        </motion.button>
      </motion.div>

      {/* Tasks Table */}
      {tasks.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">📭</div>
          <div className="empty-state-title">No tasks found</div>
          <div className="empty-state-text">Start by creating a new task or adjust your filters</div>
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
};

export default TaskList;
