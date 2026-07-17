import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import CurrentDayTasks from './CurrentDayTasks';
import '../styles/dashboard.css';

const AdminDashboard = () => {
  const navigate = useNavigate();
  const { token } = useAuth();
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (token) {
      // Fetch on component mount
      fetchDashboardSummary();

      // Set up auto-refresh polling every 15 seconds
      const interval = setInterval(fetchDashboardSummary, 15000);

      // Refetch when window regains focus
      const handleFocus = () => {
        fetchDashboardSummary();
      };
      window.addEventListener('focus', handleFocus);

      // Cleanup: remove interval and event listener on unmount
      return () => {
        clearInterval(interval);
        window.removeEventListener('focus', handleFocus);
      };
    }
  }, [token]);

  const fetchDashboardSummary = async () => {
    try {
      const response = await fetch('http://localhost:8000/api/dashboard/summary', {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to fetch dashboard summary');
      }

      const data = await response.json();
      setSummary(data);
      setError(null);
    } catch (err) {
      setError(err.message || 'Failed to load dashboard');
      console.error('Error fetching dashboard:', err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <motion.div
        className="dashboard-container"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.5 }}
      >
        <div className="loading">Loading dashboard...</div>
      </motion.div>
    );
  }

  if (error) {
    return (
      <motion.div
        className="dashboard-container"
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
      className="dashboard-container"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
    >
      <div className="dashboard-header">
        <h1>📊 Admin Dashboard</h1>
        <p>System Overview</p>
      </div>

      <div className="dashboard-grid">
        {/* Total Branches Card */}
        <motion.div
          className="dashboard-card clickable-card"
          role="button"
          tabIndex={0}
          onClick={() => navigate('/branch-management')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              navigate('/branch-management');
            }
          }}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1, duration: 0.3 }}
          whileHover={{ scale: 1.05, y: -5, boxShadow: '0 0 30px rgba(204, 255, 0, 0.3)' }}
        >
          <div className="card-icon">🏢</div>
          <div className="card-content">
            <h3>Total Branches</h3>
            <p className="card-value">{summary?.total_branches || 0}</p>
          </div>
        </motion.div>

        {/* Total Teams Card */}
        <motion.div
          className="dashboard-card clickable-card"
          role="button"
          tabIndex={0}
          onClick={() => navigate('/team-management')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              navigate('/team-management');
            }
          }}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15, duration: 0.3 }}
          whileHover={{ scale: 1.05, y: -5, boxShadow: '0 0 30px rgba(204, 255, 0, 0.3)' }}
        >
          <div className="card-icon">👥</div>
          <div className="card-content">
            <h3>Total Teams</h3>
            <p className="card-value">{summary?.total_teams || 0}</p>
          </div>
        </motion.div>

        {/* Total Users Card */}
        <motion.div
          className="dashboard-card clickable-card"
          role="button"
          tabIndex={0}
          onClick={() => navigate('/user-management')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              navigate('/user-management');
            }
          }}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2, duration: 0.3 }}
          whileHover={{ scale: 1.05, y: -5, boxShadow: '0 0 30px rgba(204, 255, 0, 0.3)' }}
        >
          <div className="card-icon">👤</div>
          <div className="card-content">
            <h3>Total Users</h3>
            <p className="card-value">{summary?.total_users || 0}</p>
          </div>
        </motion.div>

        {/* Total Tasks Card */}
        <motion.div
          className="dashboard-card clickable-card"
          role="button"
          tabIndex={0}
          onClick={() => navigate('/admin-task-control')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              navigate('/admin-task-control');
            }
          }}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25, duration: 0.3 }}
          whileHover={{ scale: 1.05, y: -5, boxShadow: '0 0 30px rgba(204, 255, 0, 0.3)' }}
        >
          <div className="card-icon">📋</div>
          <div className="card-content">
            <h3>Total Tasks</h3>
            <p className="card-value">{summary?.total_tasks || 0}</p>
          </div>
        </motion.div>

        {/* Assigned Tasks Card */}
        <motion.div
          className="dashboard-card clickable-card task-stats"
          role="button"
          tabIndex={0}
          onClick={() => navigate('/admin-task-control?filter=assigned')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              navigate('/admin-task-control?filter=assigned');
            }
          }}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3, duration: 0.3 }}
          whileHover={{ scale: 1.05, y: -5, boxShadow: '0 0 30px rgba(204, 255, 0, 0.3)' }}
        >
          <div className="card-icon">✅</div>
          <div className="card-content">
            <h3>Assigned Tasks</h3>
            <p className="card-value">{summary?.assigned_tasks || 0}</p>
          </div>
        </motion.div>

        {/* In Progress Tasks Card */}
        <motion.div
          className="dashboard-card clickable-card in-progress"
          role="button"
          tabIndex={0}
          onClick={() => navigate('/admin-task-control?filter=in-progress')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              navigate('/admin-task-control?filter=in-progress');
            }
          }}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35, duration: 0.3 }}
          whileHover={{ scale: 1.05, y: -5, boxShadow: '0 0 30px rgba(204, 255, 0, 0.3)' }}
        >
          <div className="card-icon">⚙️</div>
          <div className="card-content">
            <h3>In Progress Tasks</h3>
            <p className="card-value">{summary?.in_progress_tasks || 0}</p>
          </div>
        </motion.div>

        {/* Completed Tasks Card */}
        <motion.div
          className="dashboard-card clickable-card completed"
          role="button"
          tabIndex={0}
          onClick={() => navigate('/admin-task-control?filter=completed')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              navigate('/admin-task-control?filter=completed');
            }
          }}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4, duration: 0.3 }}
          whileHover={{ scale: 1.05, y: -5, boxShadow: '0 0 30px rgba(204, 255, 0, 0.3)' }}
        >
          <div className="card-icon">🎉</div>
          <div className="card-content">
            <h3>Completed Tasks</h3>
            <p className="card-value">{summary?.completed_tasks || 0}</p>
          </div>
        </motion.div>
      </div>

      <CurrentDayTasks userRole="admin" />
    </motion.div>
  );
};

export default AdminDashboard;
