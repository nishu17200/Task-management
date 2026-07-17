import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { hasAdminAccess } from '../utils/roleHelper';
import { formatDuration } from '../utils/analysisHelper';
import '../styles/analysis.css';

const TaskAnalysis = () => {
  const { user, token } = useAuth();
  const [summary, setSummary] = useState(null);
  const [branchWise, setBranchWise] = useState([]);
  const [teamWise, setTeamWise] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchAnalysisData();
  }, []);

  const fetchAnalysisData = async () => {
    try {
      setLoading(true);
      setError(null);

      // Fetch summary
      const summaryRes = await fetch('http://localhost:8000/api/task-analysis/summary', {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      if (summaryRes.ok) {
        const data = await summaryRes.json();
        setSummary(data);
      }

      // Fetch branch-wise
      const branchRes = await fetch('http://localhost:8000/api/task-analysis/branch-wise', {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      if (branchRes.ok) {
        const data = await branchRes.json();
        setBranchWise(data);
      }

      // Fetch team-wise
      const teamRes = await fetch('http://localhost:8000/api/task-analysis/team-wise', {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      if (teamRes.ok) {
        const data = await teamRes.json();
        setTeamWise(data);
      }
    } catch (err) {
      setError(err.message || 'Failed to load analysis data');
      console.error('Error fetching analysis:', err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <motion.div className="analysis-container" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
        <div className="loading">Loading analysis...</div>
      </motion.div>
    );
  }

  if (error) {
    return (
      <motion.div className="analysis-container" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
        <div className="error-message">⚠️ {error}</div>
      </motion.div>
    );
  }

  if (!hasAdminAccess(user)) {
    return (
      <motion.div className="analysis-container" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
        <div className="access-denied">
          <h2>Access Denied</h2>
          <p>Only administrators can view full task analysis.</p>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div className="analysis-container" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <div className="analysis-header">
        <h1>📊 Task Analysis</h1>
        <p>System-wide task metrics and overview</p>
      </div>

      {/* Summary Cards */}
      {summary && (
        <div className="summary-cards">
          <motion.div className="card" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
            <div className="card-label">Total Tasks</div>
            <div className="card-value">{summary.total_tasks}</div>
          </motion.div>
          <motion.div className="card" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
            <div className="card-label">Assigned</div>
            <div className="card-value">{summary.assigned_tasks}</div>
          </motion.div>
          <motion.div className="card in-progress" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
            <div className="card-label">In Progress</div>
            <div className="card-value">{summary.in_progress_tasks}</div>
          </motion.div>
          <motion.div className="card completed" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}>
            <div className="card-label">Completed</div>
            <div className="card-value">{summary.completed_tasks}</div>
          </motion.div>
          <motion.div className="card time" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
            <div className="card-label">Total Time Taken</div>
            <div className="card-value">{formatDuration(summary.total_actual_time_seconds)}</div>
          </motion.div>
        </div>
      )}

      {/* Branch-wise Analysis */}
      <motion.div className="analysis-section" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }}>
        <h2>📍 Branch-wise Analysis</h2>
        {branchWise.length === 0 ? (
          <div className="no-data">No branch data found</div>
        ) : (
          <div className="table-wrapper">
            <table className="analysis-table">
              <thead>
                <tr>
                  <th>Branch</th>
                  <th>Total Tasks</th>
                  <th>Assigned</th>
                  <th>In Progress</th>
                  <th>Completed</th>
                  <th>Total Time</th>
                </tr>
              </thead>
              <tbody>
                {branchWise.map(row => (
                  <tr key={row.branch_id}>
                    <td>{row.branch_name}</td>
                    <td>{row.total_tasks}</td>
                    <td>{row.assigned_tasks}</td>
                    <td>{row.in_progress_tasks}</td>
                    <td>{row.completed_tasks}</td>
                    <td>{formatDuration(row.total_actual_time_seconds)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </motion.div>

      {/* Team-wise Analysis */}
      <motion.div className="analysis-section" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }}>
        <h2>👥 Team-wise Analysis</h2>
        {teamWise.length === 0 ? (
          <div className="no-data">No team data found</div>
        ) : (
          <div className="table-wrapper">
            <table className="analysis-table">
              <thead>
                <tr>
                  <th>Branch</th>
                  <th>Team</th>
                  <th>Total Tasks</th>
                  <th>Assigned</th>
                  <th>In Progress</th>
                  <th>Completed</th>
                  <th>Total Time</th>
                </tr>
              </thead>
              <tbody>
                {teamWise.map((row, idx) => (
                  <tr key={`${row.team_id}-${idx}`}>
                    <td>{row.branch_name}</td>
                    <td>{row.team_name}</td>
                    <td>{row.total_tasks}</td>
                    <td>{row.assigned_tasks}</td>
                    <td>{row.in_progress_tasks}</td>
                    <td>{row.completed_tasks}</td>
                    <td>{formatDuration(row.total_actual_time_seconds)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
};

export default TaskAnalysis;
