import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { handleApiError } from '../utils/errorHandler';
import api from '../services/api';
import { formatDuration, formatDate } from '../utils/dateUtils';
import '../styles/admin.css';

const Reports = () => {
  const [reportData, setReportData] = useState({
    total: 0,
    byState: {},
    byPriority: {},
    byPriorityActive: {},
    byTeam: {},
    byEmployee: {},
    byCreator: {},
    averageTotalTime: 0,
    totalReopenCount: 0,
    averageReopenCount: 0,
    mostReopenedTasks: [],
    repeatTaskAnalysis: []
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchReportData();
  }, []);

  const fetchReportData = async () => {
    try {
      setLoading(true);

      // Fetch all tasks and users
      const [tasksResponse, usersResponse] = await Promise.all([
        api.get('/tasks'),
        api.get('/users')
      ]);

      const tasks = tasksResponse.data;
      const users = usersResponse.data;

      // Create a map of user ID to current name for quick lookup
      const userIdToName = {};
      users.forEach(user => {
        userIdToName[user.id] = user.full_name;
      });

      // Define active states (exclude Closed and Cancelled)
      const activeStates = ['New', 'In Progress', 'On Hold', 'Resolved', 'Reopened'];
      const activeTasks = tasks.filter(t => activeStates.includes(t.state));

      const data = {
        total: tasks.length,
        byState: {},
        byPriority: {},
        byPriorityActive: {},
        byTeam: {},
        byEmployee: {},
        byCreator: {},
        averageTotalTime: 0,
        totalReopenCount: 0,
        averageReopenCount: 0,
        mostReopenedTasks: [],
        repeatTaskAnalysis: []
      };

      tasks.forEach(task => {
        // Group by state
        data.byState[task.state] = (data.byState[task.state] || 0) + 1;

        // Group by priority (all tasks)
        data.byPriority[task.priority] = (data.byPriority[task.priority] || 0) + 1;

        // Group by team
        data.byTeam[task.assignment_group] = (data.byTeam[task.assignment_group] || 0) + 1;

        // Group by assigned employee using user ID
        if (task.assigned_to_id) {
          const employeeName = userIdToName[task.assigned_to_id] || 'Unknown User';
          const key = `${employeeName}|${task.assigned_to_id}`;
          data.byEmployee[key] = (data.byEmployee[key] || 0) + 1;
        } else {
          data.byEmployee['Unassigned|null'] = (data.byEmployee['Unassigned|null'] || 0) + 1;
        }

        // Group by task creator using user ID
        if (task.created_by_id) {
          const creatorName = userIdToName[task.created_by_id] || 'Unknown User';
          const key = `${creatorName}|${task.created_by_id}`;
          data.byCreator[key] = (data.byCreator[key] || 0) + 1;
        } else {
          data.byCreator['System|null'] = (data.byCreator['System|null'] || 0) + 1;
        }
      });

      // Calculate priority count for active tasks only
      activeTasks.forEach(task => {
        data.byPriorityActive[task.priority] = (data.byPriorityActive[task.priority] || 0) + 1;
      });

      // Calculate average total time for closed tasks
      const closedTasks = tasks.filter(t => t.state === 'Closed');
      if (closedTasks.length > 0) {
        let totalSeconds = 0;
        let validCount = 0;

        closedTasks.forEach(task => {
          if (task.created_at && task.closed_at) {
            const created = new Date(task.created_at);
            const closed = new Date(task.closed_at);
            if (!isNaN(created.getTime()) && !isNaN(closed.getTime())) {
              const diffMs = closed - created;
              if (diffMs > 0) {
                totalSeconds += Math.floor(diffMs / 1000);
                validCount += 1;
              }
            }
          }
        });

        if (validCount > 0) {
          data.averageTotalTime = Math.floor(totalSeconds / validCount);
        }
      }

      // Calculate reopen count summary
      let totalReopenCount = 0;
      let closedTasksWithReopens = 0;

      closedTasks.forEach(task => {
        const reopenCount = task.reopen_count || 0;
        totalReopenCount += reopenCount;
        if (reopenCount > 0) {
          closedTasksWithReopens += 1;
        }
      });

      data.totalReopenCount = totalReopenCount;
      if (closedTasksWithReopens > 0) {
        data.averageReopenCount = totalReopenCount / closedTasksWithReopens;
      }

      // Get most reopened tasks (top 5)
      data.mostReopenedTasks = closedTasks
        .filter(t => t.reopen_count > 0)
        .sort((a, b) => (b.reopen_count || 0) - (a.reopen_count || 0))
        .slice(0, 5);

      // Calculate repeat task analysis
      const normalize = (str) => {
        if (!str) return 'unknown';
        return str.toString().toLowerCase().trim().replace(/\s+/g, ' ');
      };

      const repeatPatterns = {};
      tasks.forEach(task => {
        const patternKey = [
          normalize(task.category),
          normalize(task.subcategory),
          normalize(task.assignment_group),
          normalize(task.short_description)
        ].join(' | ');

        if (!repeatPatterns[patternKey]) {
          repeatPatterns[patternKey] = {
            task_pattern: patternKey,
            category: task.category || 'unknown',
            subcategory: task.subcategory || 'unknown',
            assignment_group: task.assignment_group || 'unknown',
            summary: task.short_description || 'unknown',
            tasks: [],
            repeat_count: 0,
            last_occurred: task.created_at,
            average_total_time_seconds: 0,
            average_reopen_count: 0
          };
        }

        repeatPatterns[patternKey].tasks.push(task);
        repeatPatterns[patternKey].repeat_count = repeatPatterns[patternKey].tasks.length;

        // Update last_occurred to most recent created_at
        if (task.created_at) {
          const taskDate = new Date(task.created_at);
          const lastDate = new Date(repeatPatterns[patternKey].last_occurred);
          if (taskDate > lastDate) {
            repeatPatterns[patternKey].last_occurred = task.created_at;
          }
        }
      });

      // Filter to only repeated patterns and calculate metrics
      data.repeatTaskAnalysis = Object.values(repeatPatterns)
        .filter(pattern => pattern.repeat_count > 1)
        .map(pattern => {
          // Calculate average total time
          let totalSeconds = 0;
          let validCount = 0;

          pattern.tasks.forEach(task => {
            if (task.created_at && task.closed_at) {
              const created = new Date(task.created_at);
              const closed = new Date(task.closed_at);
              if (!isNaN(created.getTime()) && !isNaN(closed.getTime())) {
                const diffMs = closed - created;
                if (diffMs > 0) {
                  totalSeconds += Math.floor(diffMs / 1000);
                  validCount += 1;
                }
              }
            }
          });

          if (validCount > 0) {
            pattern.average_total_time_seconds = Math.floor(totalSeconds / validCount);
          } else {
            pattern.average_total_time_seconds = 0;
          }

          // Calculate average reopen count
          let totalReopens = 0;
          pattern.tasks.forEach(task => {
            totalReopens += task.reopen_count || 0;
          });
          pattern.average_reopen_count = totalReopens / pattern.tasks.length;

          // Remove tasks array before returning
          delete pattern.tasks;
          return pattern;
        })
        .sort((a, b) => {
          // Sort by repeat_count descending, then by last_occurred descending
          if (b.repeat_count !== a.repeat_count) {
            return b.repeat_count - a.repeat_count;
          }
          return new Date(b.last_occurred) - new Date(a.last_occurred);
        })
        .slice(0, 20);

      setReportData(data);
    } catch (err) {
      handleApiError(err, 'Failed to load report data');
    } finally {
      setLoading(false);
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
        className="admin-container"
        variants={containerVariants}
        initial="hidden"
        animate="visible"
      >
        <div className="loading">Loading reports...</div>
      </motion.div>
    );
  }

  return (
    <motion.div
      className="admin-container"
      variants={containerVariants}
      initial="hidden"
      animate="visible"
    >
      <div className="admin-header">
        <h1 className="admin-title">📈 Reports & Analytics</h1>
        <p className="admin-subtitle">System-wide task statistics and analytics</p>
      </div>

      <div className="reports-grid">
        {/* Total Tasks Card */}
        <motion.div
          className="report-card"
          whileHover={{ y: -5 }}
          transition={{ duration: 0.3 }}
        >
          <h3>Total Tasks</h3>
          <div className="report-value">{reportData.total}</div>
        </motion.div>

        {/* Reopened Card */}
        <motion.div
          className="report-card"
          whileHover={{ y: -5 }}
          transition={{ duration: 0.3 }}
        >
          <h3>Reopened</h3>
          <div className="report-value">{reportData.byState?.Reopened || 0}</div>
        </motion.div>

        {/* By State Section */}
        <motion.div
          className="report-section"
          whileHover={{ y: -5 }}
          transition={{ duration: 0.3 }}
        >
          <h3>Tasks by State</h3>
          <div className="report-list">
            {Object.entries(reportData.byState).map(([state, count]) => (
              <div key={state} className="report-item">
                <span className={`state-badge state-${state?.toLowerCase().replace(/\s+/g, '-')}`}>
                  {state}
                </span>
                <span className="report-count">{count}</span>
              </div>
            ))}
          </div>
        </motion.div>

        {/* By Priority (Active Only) Section */}
        <motion.div
          className="report-section"
          whileHover={{ y: -5 }}
          transition={{ duration: 0.3 }}
        >
          <h3>Active Priority Count</h3>
          <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '15px' }}>
            (New, In Progress, On Hold, Resolved, Reopened)
          </p>
          <div className="report-list">
            {Object.entries(reportData.byPriorityActive).map(([priority, count]) => (
              <div key={priority} className="report-item">
                <span className={`priority-badge priority-${priority?.toLowerCase()}`}>
                  {priority}
                </span>
                <span className="report-count">{count}</span>
              </div>
            ))}
          </div>
        </motion.div>

        {/* By Priority (All Time) Section */}
        <motion.div
          className="report-section"
          whileHover={{ y: -5 }}
          transition={{ duration: 0.3 }}
        >
          <h3>All Time Priority Count</h3>
          <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '15px' }}>
            (All tasks including Closed & Cancelled)
          </p>
          <div className="report-list">
            {Object.entries(reportData.byPriority).map(([priority, count]) => (
              <div key={priority} className="report-item">
                <span className={`priority-badge priority-${priority?.toLowerCase()}`}>
                  {priority}
                </span>
                <span className="report-count">{count}</span>
              </div>
            ))}
          </div>
        </motion.div>

        {/* By Team Section */}
        <motion.div
          className="report-section"
          whileHover={{ y: -5 }}
          transition={{ duration: 0.3 }}
        >
          <h3>Tasks by Team</h3>
          <div className="report-list">
            {Object.entries(reportData.byTeam)
              .sort((a, b) => b[1] - a[1])
              .slice(0, 10)
              .map(([team, count]) => (
                <div key={team} className="report-item">
                  <span className="team-name">{team}</span>
                  <span className="report-count">{count}</span>
                </div>
              ))}
          </div>
        </motion.div>

        {/* By Employee Section */}
        <motion.div
          className="report-section"
          whileHover={{ y: -5 }}
          transition={{ duration: 0.3 }}
        >
          <h3>Tasks by Employee (Assigned To)</h3>
          <div className="report-list">
            {Object.entries(reportData.byEmployee)
              .sort((a, b) => b[1] - a[1])
              .slice(0, 10)
              .map(([key, count]) => {
                const employeeName = key.split('|')[0];
                return (
                  <div key={key} className="report-item">
                    <span className="employee-name">{employeeName}</span>
                    <span className="report-count">{count}</span>
                  </div>
                );
              })}
          </div>
        </motion.div>

        {/* By Creator Section */}
        <motion.div
          className="report-section"
          whileHover={{ y: -5 }}
          transition={{ duration: 0.3 }}
        >
          <h3>Tasks by Creator</h3>
          <div className="report-list">
            {Object.entries(reportData.byCreator)
              .sort((a, b) => b[1] - a[1])
              .slice(0, 10)
              .map(([key, count]) => {
                const creatorName = key.split('|')[0];
                return (
                  <div key={key} className="report-item">
                    <span className="employee-name">{creatorName}</span>
                    <span className="report-count">{count}</span>
                  </div>
                );
              })}
          </div>
        </motion.div>

        {/* Average Total Time for Closed Tasks Section */}
        <motion.div
          className="report-section"
          whileHover={{ y: -5 }}
          transition={{ duration: 0.3 }}
        >
          <h3>Average Total Time (Closed Tasks)</h3>
          <div className="report-list">
            <div className="report-item">
              <span style={{ color: 'var(--text-secondary)' }}>Average Time to Close</span>
              <span className="report-count" style={{ color: 'var(--gradient-cyan)', fontSize: '16px', fontWeight: '700' }}>
                {reportData.averageTotalTime > 0 ? formatDuration(reportData.averageTotalTime) : 'No data'}
              </span>
            </div>
            {reportData.averageTotalTime > 0 && (
              <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '10px', paddingTop: '10px', borderTop: '1px solid rgba(255,255,255,0.1)' }}>
                <div>Based on {reportData.byState?.Closed || 0} closed tasks</div>
              </div>
            )}
          </div>
        </motion.div>

        {/* Reopen Count Summary Section */}
        <motion.div
          className="report-section"
          whileHover={{ y: -5 }}
          transition={{ duration: 0.3 }}
        >
          <h3>Reopen Count Summary</h3>
          <div className="report-list">
            <div className="report-item">
              <span style={{ color: 'var(--text-secondary)' }}>Total Reopens (All Closed Tasks)</span>
              <span className="report-count" style={{ color: '#ff6b35', fontSize: '16px', fontWeight: '700' }}>
                {reportData.totalReopenCount}
              </span>
            </div>
            {reportData.totalReopenCount > 0 && (
              <>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '15px', paddingTop: '10px', borderTop: '1px solid rgba(255,255,255,0.1)' }}>
                  <div style={{ marginBottom: '5px' }}>
                    Average Reopens per Reopened Task: <span style={{ color: '#00d4ff', fontWeight: '600' }}>{reportData.averageReopenCount.toFixed(1)}</span>
                  </div>
                </div>

                {reportData.mostReopenedTasks.length > 0 && (
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '15px', paddingTop: '10px', borderTop: '1px solid rgba(255,255,255,0.1)' }}>
                    <div style={{ marginBottom: '10px', fontWeight: '600', color: 'var(--text-primary)' }}>Most Reopened Tasks</div>
                    {reportData.mostReopenedTasks.map(task => (
                      <div key={task.id} style={{ marginBottom: '5px', display: 'flex', justifyContent: 'space-between' }}>
                        <span>{task.task_number}</span>
                        <span style={{ color: '#ff6b35', fontWeight: '600' }}>{task.reopen_count}×</span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
            {reportData.totalReopenCount === 0 && (
              <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '10px', paddingTop: '10px', borderTop: '1px solid rgba(255,255,255,0.1)' }}>
                No reopened tasks
              </div>
            )}
          </div>
        </motion.div>
      </div>

      {/* Repeat Task Analysis Section */}
      <div style={{ marginTop: '40px' }}>
        <motion.div
          className="report-section"
          whileHover={{ y: -5 }}
          transition={{ duration: 0.3 }}
        >
          <h3>🔄 Repeat Task Analysis</h3>
          {reportData.repeatTaskAnalysis && reportData.repeatTaskAnalysis.length > 0 ? (
            <div style={{ overflowX: 'auto' }}>
              <table style={{
                width: '100%',
                borderCollapse: 'collapse',
                color: 'var(--text-secondary)',
                fontSize: '13px'
              }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
                    <th style={{ textAlign: 'left', padding: '10px', minWidth: '250px', color: 'var(--text-primary)', fontWeight: '600' }}>Task Pattern</th>
                    <th style={{ textAlign: 'center', padding: '10px', minWidth: '80px', color: 'var(--text-primary)', fontWeight: '600' }}>Repeat Count</th>
                    <th style={{ textAlign: 'left', padding: '10px', minWidth: '120px', color: 'var(--text-primary)', fontWeight: '600' }}>Assignment Group</th>
                    <th style={{ textAlign: 'left', padding: '10px', minWidth: '120px', color: 'var(--text-primary)', fontWeight: '600' }}>Last Occurred</th>
                    <th style={{ textAlign: 'center', padding: '10px', minWidth: '100px', color: 'var(--text-primary)', fontWeight: '600' }}>Avg Total Time</th>
                    <th style={{ textAlign: 'center', padding: '10px', minWidth: '100px', color: 'var(--text-primary)', fontWeight: '600' }}>Avg Reopens</th>
                  </tr>
                </thead>
                <tbody>
                  {reportData.repeatTaskAnalysis.map((pattern, idx) => {
                    const patternDisplay = `${pattern.category} / ${pattern.subcategory} / ${pattern.summary}`;
                    const truncatedPattern = patternDisplay.length > 40 ? patternDisplay.substring(0, 40) + '...' : patternDisplay;
                    return (
                      <tr key={idx} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)', hover: { backgroundColor: 'rgba(255,255,255,0.05)' } }}>
                        <td style={{ padding: '12px 10px', color: 'var(--text-secondary)' }} title={patternDisplay}>
                          {truncatedPattern}
                        </td>
                        <td style={{ padding: '12px 10px', textAlign: 'center', color: '#ff6b35', fontWeight: '600' }}>
                          {pattern.repeat_count}×
                        </td>
                        <td style={{ padding: '12px 10px', color: 'var(--text-secondary)' }}>
                          {pattern.assignment_group && pattern.assignment_group !== 'unknown' ? pattern.assignment_group : '-'}
                        </td>
                        <td style={{ padding: '12px 10px', color: 'var(--text-secondary)', fontSize: '12px' }}>
                          {pattern.last_occurred ? formatDate(pattern.last_occurred) : 'N/A'}
                        </td>
                        <td style={{ padding: '12px 10px', textAlign: 'center', color: 'var(--gradient-cyan)' }}>
                          {pattern.average_total_time_seconds > 0 ? formatDuration(pattern.average_total_time_seconds) : '0m'}
                        </td>
                        <td style={{ padding: '12px 10px', textAlign: 'center', color: '#00d4ff' }}>
                          {pattern.average_reopen_count > 0 ? pattern.average_reopen_count.toFixed(1) : '0'}×
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '14px' }}>
              No repeated tasks found.
            </div>
          )}
        </motion.div>
      </div>

      <div className="refresh-section">
        <button className="btn btn-primary" onClick={fetchReportData}>
          Refresh Reports
        </button>
      </div>
    </motion.div>
  );
};

export default Reports;
