import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import CurrentDayTasks from './CurrentDayTasks';
import '../styles/dashboard.css';

const EmployeeDashboard = () => {
  const { token } = useAuth();
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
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
        <h1>📊 My Dashboard</h1>
        <p>Your Personal Task Overview</p>
      </div>

      <div className="dashboard-grid">
        <motion.div
          className="dashboard-card"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1, duration: 0.3 }}
        >
          <div className="card-icon">📋</div>
          <div className="card-content">
            <h3>My Assigned Tasks</h3>
            <p className="card-value">{summary?.my_assigned_tasks ?? summary?.total_assigned_to_me ?? 0}</p>
          </div>
        </motion.div>

        <motion.div
          className="dashboard-card task-stats"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15, duration: 0.3 }}
        >
          <div className="card-icon">✅</div>
          <div className="card-content">
            <h3>Assigned To Me</h3>
            <p className="card-value">{summary?.assigned_to_me ?? summary?.assigned_tasks ?? 0}</p>
          </div>
        </motion.div>

        <motion.div
          className="dashboard-card in-progress"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2, duration: 0.3 }}
        >
          <div className="card-icon">⚙️</div>
          <div className="card-content">
            <h3>In Progress</h3>
            <p className="card-value">{summary?.in_progress_tasks || 0}</p>
          </div>
        </motion.div>

        <motion.div
          className="dashboard-card completed"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25, duration: 0.3 }}
        >
          <div className="card-icon">🎉</div>
          <div className="card-content">
            <h3>Completed</h3>
            <p className="card-value">{summary?.completed_tasks || 0}</p>
          </div>
        </motion.div>
      </div>

      <CurrentDayTasks userRole="employee" />
    </motion.div>
  );
};

export default EmployeeDashboard;
