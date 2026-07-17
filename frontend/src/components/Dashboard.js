import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { taskService } from '../services/api';
import { formatDateTime, formatDate, formatDuration, calculateTotalTime } from '../utils/dateUtils';

const Dashboard = () => {
  const navigate = useNavigate();
  const [stats, setStats] = useState({
    total: 0,
    new: 0,
    inProgress: 0,
    resolved: 0,
    reopened: 0,
    closed: 0,
    cancelled: 0,
    p1: 0,
    p2: 0,
    p3: 0,
    p4: 0,
    branches: 0,
    teams: 0,
    users: 0,
  });
  const [recentTasks, setRecentTasks] = useState([]);
  const [closedTasks, setClosedTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Auto-refresh dashboard every 5 seconds to reflect user/branch/team changes
  useEffect(() => {
    const fetchDashboardData = async () => {
      try {
        setLoading(true);
        setError(null);
        console.log('Fetching dashboard data from API...');

        // Fetch tasks
        const tasksResponse = await taskService.getTasks({ limit: 1000 });
        const tasks = tasksResponse.data || [];

        // Fetch branches
        const branchesRes = await fetch('http://localhost:8000/api/branches/active');
        const branches = branchesRes.ok ? await branchesRes.json() : [];

        // Fetch teams
        const teamsRes = await fetch('http://localhost:8000/api/teams/active');
        const teams = teamsRes.ok ? await teamsRes.json() : [];

        // Fetch users
        const usersRes = await fetch('http://localhost:8000/api/users');
        const users = usersRes.ok ? await usersRes.json() : [];

        // Define active states (exclude Closed and Cancelled)
        const activeStates = ['New', 'In Progress', 'On Hold', 'Resolved', 'Reopened'];
        const activeTasks = tasks.filter((t) => activeStates.includes(t.state));

        const newStats = {
          total: tasks.length,
          new: tasks.filter((i) => i.state === 'New').length,
          inProgress: tasks.filter((i) => i.state === 'In Progress').length,
          resolved: tasks.filter((i) => i.state === 'Resolved').length,
          reopened: tasks.filter((i) => i.state === 'Reopened').length,
          closed: tasks.filter((i) => i.state === 'Closed').length,
          cancelled: tasks.filter((i) => i.state === 'Canceled').length,
          p1: activeTasks.filter((i) => i.priority === 'P1').length,
          p2: activeTasks.filter((i) => i.priority === 'P2').length,
          p3: activeTasks.filter((i) => i.priority === 'P3').length,
          p4: activeTasks.filter((i) => i.priority === 'P4').length,
          branches: branches.length,
          teams: teams.length,
          users: users.length,
        };

        // Separate recent and closed tasks
        const recentTasksList = activeTasks.slice(0, 10);
        const closedTasksList = tasks.filter((t) => t.state === 'Closed').slice(0, 10);

        setStats(newStats);
        setRecentTasks(recentTasksList);
        setClosedTasks(closedTasksList);
      } catch (err) {
        console.error('Failed to fetch dashboard data:', err);
        setError(`Failed to load dashboard: ${err.message || 'Unknown error'}`);
        setStats({
          total: 0,
          new: 0,
          inProgress: 0,
          resolved: 0,
          reopened: 0,
          closed: 0,
          cancelled: 0,
          p1: 0,
          p2: 0,
          p3: 0,
          p4: 0,
          branches: 0,
          teams: 0,
          users: 0,
        });
        setRecentTasks([]);
        setClosedTasks([]);
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardData();

    // Set up auto-refresh every 5 seconds
    const refreshInterval = setInterval(fetchDashboardData, 5000);

    // Cleanup interval on unmount
    return () => clearInterval(refreshInterval);
  }, []);

  if (loading) {
    return (
      <div className="loading">
        <div className="spinner"></div>
        <p>Loading Dashboard...</p>
      </div>
    );
  }

  if (error) {
    return <div className="alert alert-error">{error}</div>;
  }

  const StatCard = ({ icon, title, value, color, delay, onClick }) => (
    <motion.div
      className="card stat-card"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.5, ease: 'easeOut' }}
      whileHover={{ scale: 1.05, y: -10 }}
      onClick={onClick}
      style={{ cursor: onClick ? 'pointer' : 'default' }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
        <div style={{ fontSize: '32px' }}>{icon}</div>
        <div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '12px', marginBottom: '5px' }}>
            {title}
          </p>
          <h3
            style={{
              fontSize: '28px',
              fontWeight: '700',
              margin: 0,
              background: `linear-gradient(135deg, ${color}, var(--gradient-pink))`,
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
            }}
          >
            {value}
          </h3>
        </div>
      </div>
    </motion.div>
  );

  return (
    <>
      {/* Branches, Teams, Users Cards */}
      <motion.div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '20px',
          marginBottom: '30px',
        }}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ staggerChildren: 0.1, delayChildren: 0.2 }}
      >
        <StatCard
          icon="🏢"
          title="Total Branches"
          value={stats.branches}
          color="var(--gradient-cyan)"
          delay={0}
          onClick={() => navigate('/dashboard/details/branches')}
        />
        <StatCard
          icon="👥"
          title="Total Teams"
          value={stats.teams}
          color="var(--gradient-orange)"
          delay={0.1}
          onClick={() => navigate('/dashboard/details/teams')}
        />
        <StatCard
          icon="👤"
          title="Total Users"
          value={stats.users}
          color="var(--gradient-purple)"
          delay={0.2}
          onClick={() => navigate('/dashboard/details/users')}
        />
      </motion.div>

      {/* Statistics Cards */}
      <motion.div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '20px',
          marginBottom: '30px',
        }}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ staggerChildren: 0.1, delayChildren: 0.2 }}
      >
        <StatCard
          icon="📊"
          title="Total Tasks"
          value={stats.total}
          color="var(--gradient-cyan)"
          delay={0}
          onClick={() => navigate('/dashboard/details/tasks')}
        />
        <StatCard
          icon="✨"
          title="Assigned Tasks"
          value={stats.total - (stats.closed + stats.cancelled)}
          color="var(--gradient-cyan)"
          delay={0.1}
          onClick={() => navigate('/dashboard/details/assigned-tasks')}
        />
        <StatCard
          icon="⚡"
          title="In Progress"
          value={stats.inProgress}
          color="var(--gradient-orange)"
          delay={0.2}
          onClick={() => navigate('/dashboard/details/in-progress-tasks')}
        />
        <StatCard
          icon="✅"
          title="Completed"
          value={stats.closed + stats.resolved}
          color="var(--gradient-purple)"
          delay={0.3}
          onClick={() => navigate('/dashboard/details/completed-tasks')}
        />
        <StatCard icon="🔄" title="Reopened" value={stats.reopened} color="#00d4ff" delay={0.4} />
        <StatCard icon="🔒" title="Closed" value={stats.closed} color="var(--text-secondary)" delay={0.5} />
        {stats.cancelled > 0 && <StatCard icon="✗" title="Cancelled" value={stats.cancelled} color="#ff1654" delay={0.6} />}
      </motion.div>

      {/* Priority Distribution */}
      <motion.div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '20px',
          marginBottom: '30px',
        }}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ staggerChildren: 0.15, delayChildren: 0.5 }}
      >
        <motion.div
          className="card"
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.5, duration: 0.5 }}
          whileHover={{ scale: 1.02 }}
        >
          <h3 style={{ marginBottom: '20px', color: 'var(--text-primary)', fontSize: '16px', fontWeight: '700' }}>
            📈 By State
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
            {[
              { label: 'New', value: stats.new, color: '#00d4ff' },
              { label: 'In Progress', value: stats.inProgress, color: '#ff6b35' },
              { label: 'Resolved', value: stats.resolved, color: '#10b981' },
              { label: 'Reopened', value: stats.reopened, color: '#00d4ff' },
              { label: 'Closed', value: stats.closed, color: '#6b7280' },
              { label: 'Cancelled', value: stats.cancelled, color: '#ff1654' },
            ].map((item, idx) => (
              <motion.div
                key={item.label}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.5 + idx * 0.1 }}
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
              >
                <span style={{ color: 'var(--text-secondary)', fontSize: '13px', fontWeight: '600' }}>
                  {item.label}
                </span>
                <div
                  style={{
                    flex: 1,
                    marginLeft: '10px',
                    marginRight: '10px',
                    backgroundColor: 'rgba(255, 255, 255, 0.05)',
                    borderRadius: '10px',
                    overflow: 'hidden',
                    height: '6px',
                  }}
                >
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${stats.total > 0 ? (item.value / stats.total) * 100 : 0}%` }}
                    transition={{ delay: 0.7 + idx * 0.1, duration: 0.8, ease: 'easeOut' }}
                    style={{
                      height: '100%',
                      background: `linear-gradient(90deg, ${item.color}, var(--gradient-pink))`,
                      borderRadius: '10px',
                      boxShadow: `0 0 10px ${item.color}40`,
                    }}
                  />
                </div>
                <span style={{ color: item.color, fontWeight: '700', fontSize: '13px', minWidth: '30px' }}>
                  {item.value}
                </span>
              </motion.div>
            ))}
          </div>
        </motion.div>

        <motion.div
          className="card"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.5, duration: 0.5 }}
          whileHover={{ scale: 1.02 }}
        >
          <h3 style={{ marginBottom: '20px', color: 'var(--text-primary)', fontSize: '16px', fontWeight: '700' }}>
            🎯 By Priority
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {[
              { label: 'P1', value: stats.p1, color: '#ff1654' },
              { label: 'P2', value: stats.p2, color: '#ff6b35' },
              { label: 'P3', value: stats.p3, color: '#00d4ff' },
              { label: 'P4', value: stats.p4, color: '#10b981' },
            ].map((item, idx) => (
              <motion.div
                key={item.label}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.5 + idx * 0.1 }}
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
              >
                <span
                  className="badge"
                  style={{
                    background: `rgba(${item.color === '#ff1654' ? '255, 22, 84' : item.color === '#ff6b35' ? '255, 107, 53' : item.color === '#00d4ff' ? '0, 212, 255' : '16, 185, 129'}, 0.15)`,
                    color: item.color,
                  }}
                >
                  {item.label}
                </span>
                <motion.span
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.7 + idx * 0.1 }}
                  style={{ fontWeight: '700', color: item.color, fontSize: '14px' }}
                >
                  {item.value}
                </motion.span>
              </motion.div>
            ))}
          </div>
        </motion.div>
      </motion.div>

      {/* Recent Tasks */}
      <motion.div
        className="card"
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.8, duration: 0.5 }}
      >
        <div className="card-header">
          <h3 style={{ margin: 0 }}>📋 Recent Tasks</h3>
          <Link to="/tasks" className="btn btn-primary">
            View All
          </Link>
        </div>

        {recentTasks.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">📝</div>
            <div className="empty-state-title">No tasks yet</div>
            <p style={{ color: 'var(--text-secondary)' }}>Start creating tasks to see them here</p>
          </div>
        ) : (
          <div className="table-wrapper">
            <motion.table
              className="table"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.9, duration: 0.5 }}
            >
              <thead>
                <tr>
                  <th>Number</th>
                  <th>Summary</th>
                  <th>State</th>
                  <th>Priority</th>
                  <th>Assigned To</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {recentTasks.map((task, idx) => (
                  <motion.tr
                    key={task.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 1 + idx * 0.05 }}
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
                    <td>{task.short_description.substring(0, 40)}...</td>
                    <td>
                      <span className={`badge badge-${task.state.toLowerCase().replace(' ', '-')}`}>
                        {task.state}
                      </span>
                    </td>
                    <td>
                      <span className={`badge badge-${task.priority.toLowerCase()}`}>{task.priority}</span>
                    </td>
                    <td>{task.assigned_to || '-'}</td>
                    <td>{formatDate(task.created_at)}</td>
                  </motion.tr>
                ))}
              </tbody>
            </motion.table>
          </div>
        )}
      </motion.div>

      {/* Closed Tasks */}
      <motion.div
        className="card"
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1.0, duration: 0.5 }}
      >
        <div className="card-header">
          <h3 style={{ margin: 0 }}>🔒 Closed Tasks</h3>
          <Link to="/tasks" className="btn btn-primary">
            View All
          </Link>
        </div>

        {closedTasks.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">✅</div>
            <div className="empty-state-title">No closed tasks</div>
            <p style={{ color: 'var(--text-secondary)' }}>Completed tasks will appear here</p>
          </div>
        ) : (
          <div className="table-wrapper">
            <motion.table
              className="table"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 1.1, duration: 0.5 }}
            >
              <thead>
                <tr>
                  <th style={{ minWidth: '100px' }}>Number</th>
                  <th style={{ minWidth: '200px' }}>Summary</th>
                  <th style={{ minWidth: '120px' }}>Assigned To</th>
                  <th style={{ minWidth: '80px' }}>Work Time</th>
                  <th style={{ minWidth: '80px' }}>Hold Time</th>
                  <th style={{ minWidth: '80px' }}>Total Time</th>
                  <th style={{ minWidth: '70px' }}>Reopened</th>
                  <th style={{ minWidth: '90px' }}>Closed</th>
                </tr>
              </thead>
              <tbody>
                {closedTasks.map((task, idx) => {
                  const totalTime = calculateTotalTime(task.created_at, task.closed_at);
                  const workTimeDisplay = formatDuration(task.work_time_seconds);
                  const holdTimeDisplay = formatDuration(task.hold_time_seconds);
                  const totalTimeDisplay = totalTime !== null ? formatDuration(totalTime) : '0m';
                  const reopenedDisplay = `${task.reopen_count || 0}×`;
                  const closedDisplay = formatDate(task.closed_at);

                  return (
                    <motion.tr
                      key={task.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 1.2 + idx * 0.05 }}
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
                      <td>{task.short_description?.substring(0, 40) || '-'}...</td>
                      <td style={{ color: 'var(--text-secondary)' }}>{task.assigned_to || 'N/A'}</td>
                      <td style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>{workTimeDisplay}</td>
                      <td style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>{holdTimeDisplay}</td>
                      <td style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>{totalTimeDisplay}</td>
                      <td style={{ color: task.reopen_count > 0 ? '#ff6b35' : 'var(--text-secondary)', fontSize: '13px', fontWeight: task.reopen_count > 0 ? '600' : '400' }}>
                        {reopenedDisplay}
                      </td>
                      <td style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>{closedDisplay}</td>
                    </motion.tr>
                  );
                })}
              </tbody>
            </motion.table>
          </div>
        )}
      </motion.div>
    </>
  );
};

export default Dashboard;
