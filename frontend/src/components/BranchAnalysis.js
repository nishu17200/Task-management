import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import '../styles/analysis.css';

const BranchAnalysis = () => {
  const { token } = useAuth();
  const [summary, setSummary] = useState(null);
  const [teamAnalysis, setTeamAnalysis] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchBranchAnalysis();
  }, []);

  const fetchBranchAnalysis = async () => {
    try {
      const response = await fetch('http://localhost:8000/api/task-analysis/summary', {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to fetch branch analysis');
      }

      const data = await response.json();
      setSummary(data);
      setError(null);

      // Try to fetch team-wise analysis if available
      try {
        const teamResponse = await fetch('http://localhost:8000/api/task-analysis/team-wise', {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        });

        if (teamResponse.ok) {
          const teamData = await teamResponse.json();
          setTeamAnalysis(teamData || []);
        }
      } catch (teamErr) {
        console.log('Team analysis not available, skipping...');
      }
    } catch (err) {
      setError(err.message || 'Failed to load branch analysis');
      console.error('Error fetching branch analysis:', err);
    } finally {
      setLoading(false);
    }
  };

  const formatTime = (seconds) => {
    if (!seconds) return '0h 0m';
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return `${hours}h ${minutes}m`;
  };

  if (loading) {
    return (
      <motion.div
        className="analysis-container"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.5 }}
      >
        <div className="loading">Loading branch analysis...</div>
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
        <h1>📊 Branch Analysis</h1>
        <p>Task analysis for your branch</p>
      </div>

      {summary && (
        <>
          <div className="analysis-grid">
            <motion.div
              className="analysis-card"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1, duration: 0.3 }}
            >
              <div className="card-icon">📋</div>
              <div className="card-content">
                <h3>Total Tasks</h3>
                <p className="card-value">{summary.total_tasks || 0}</p>
              </div>
            </motion.div>

            <motion.div
              className="analysis-card"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15, duration: 0.3 }}
            >
              <div className="card-icon">✅</div>
              <div className="card-content">
                <h3>Assigned Tasks</h3>
                <p className="card-value">{summary.assigned_tasks || 0}</p>
              </div>
            </motion.div>

            <motion.div
              className="analysis-card"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2, duration: 0.3 }}
            >
              <div className="card-icon">⚙️</div>
              <div className="card-content">
                <h3>In Progress Tasks</h3>
                <p className="card-value">{summary.in_progress_tasks || 0}</p>
              </div>
            </motion.div>

            <motion.div
              className="analysis-card"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.25, duration: 0.3 }}
            >
              <div className="card-icon">🎉</div>
              <div className="card-content">
                <h3>Completed Tasks</h3>
                <p className="card-value">{summary.completed_tasks || 0}</p>
              </div>
            </motion.div>

            <motion.div
              className="analysis-card"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3, duration: 0.3 }}
            >
              <div className="card-icon">⏱️</div>
              <div className="card-content">
                <h3>Total Actual Time</h3>
                <p className="card-value">{formatTime(summary.total_actual_time_seconds)}</p>
              </div>
            </motion.div>

            {summary.average_actual_time_seconds && (
              <motion.div
                className="analysis-card"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.35, duration: 0.3 }}
              >
                <div className="card-icon">📊</div>
                <div className="card-content">
                  <h3>Average Time per Task</h3>
                  <p className="card-value">{formatTime(summary.average_actual_time_seconds)}</p>
                </div>
              </motion.div>
            )}
          </div>

          {teamAnalysis.length > 0 && (
            <div className="team-analysis-section">
              <h2>Team-wise Analysis</h2>
              <div className="team-analysis-grid">
                {teamAnalysis.map((team, idx) => (
                  <motion.div
                    key={idx}
                    className="team-analysis-card"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1 + idx * 0.05, duration: 0.3 }}
                  >
                    <h3>{team.team_name || 'Unknown Team'}</h3>
                    <div className="team-stats">
                      <div className="stat">
                        <span className="stat-label">Total Tasks:</span>
                        <span className="stat-value">{team.total_tasks || 0}</span>
                      </div>
                      <div className="stat">
                        <span className="stat-label">Completed:</span>
                        <span className="stat-value">{team.completed_tasks || 0}</span>
                      </div>
                      <div className="stat">
                        <span className="stat-label">In Progress:</span>
                        <span className="stat-value">{team.in_progress_tasks || 0}</span>
                      </div>
                      {team.total_actual_time_seconds && (
                        <div className="stat">
                          <span className="stat-label">Total Time:</span>
                          <span className="stat-value">{formatTime(team.total_actual_time_seconds)}</span>
                        </div>
                      )}
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </motion.div>
  );
};

export default BranchAnalysis;
