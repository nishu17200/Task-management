import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { taskService } from '../services/api';
import '../styles/dashboard-details.css';

const DashboardDetails = () => {
  const { type } = useParams();
  const navigate = useNavigate();
  const { token } = useAuth();
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    fetchDetails();
  }, [type]);

  const fetchDetails = async () => {
    try {
      setLoading(true);
      setError(null);

      let details = [];
      let title = '';

      const headers = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      };

      if (type === 'branches') {
        const response = await fetch('http://localhost:8000/api/branches/active', { headers });
        if (!response.ok) throw new Error('Failed to fetch branches');
        details = await response.json();
        title = 'All Branches';
      } else if (type === 'teams') {
        const response = await fetch('http://localhost:8000/api/teams/active', { headers });
        if (!response.ok) throw new Error('Failed to fetch teams');
        details = await response.json();
        title = 'All Teams';
      } else if (type === 'users') {
        const response = await fetch('http://localhost:8000/api/users', { headers });
        if (!response.ok) throw new Error('Failed to fetch users');
        details = await response.json();
        title = 'All Users';
      } else if (type === 'tasks') {
        const response = await taskService.getTasks({ limit: 1000 });
        details = response.data || [];
        title = 'All Tasks';
      } else if (type === 'assigned-tasks') {
        const response = await taskService.getTasks({ limit: 1000 });
        details = (response.data || []).filter(t => t.assigned_to);
        title = 'Assigned Tasks';
      } else if (type === 'in-progress-tasks') {
        const response = await taskService.getTasks({ limit: 1000 });
        details = (response.data || []).filter(t => t.state === 'In Progress');
        title = 'In Progress Tasks';
      } else if (type === 'completed-tasks') {
        const response = await taskService.getTasks({ limit: 1000 });
        details = (response.data || []).filter(t => t.state === 'Closed' || t.state === 'Resolved');
        title = 'Completed Tasks';
      }

      setData(details);
    } catch (err) {
      console.error('Error fetching details:', err);
      setError(err.message || 'Failed to load details');
    } finally {
      setLoading(false);
    }
  };

  const filteredData = data.filter(item => {
    const searchLower = searchTerm.toLowerCase();
    if (type === 'branches') return item.name?.toLowerCase().includes(searchLower);
    if (type === 'teams') return item.name?.toLowerCase().includes(searchLower);
    if (type === 'users') return (
      item.full_name?.toLowerCase().includes(searchLower) ||
      item.email?.toLowerCase().includes(searchLower)
    );
    if (type?.includes('tasks')) return (
      item.title?.toLowerCase().includes(searchLower) ||
      item.description?.toLowerCase().includes(searchLower)
    );
    return true;
  });

  const getTitle = () => {
    const titles = {
      branches: 'All Branches',
      teams: 'All Teams',
      users: 'All Users',
      tasks: 'All Tasks',
      'assigned-tasks': 'Assigned Tasks',
      'in-progress-tasks': 'In Progress Tasks',
      'completed-tasks': 'Completed Tasks',
    };
    return titles[type] || 'Details';
  };

  const renderBranchRow = (branch) => (
    <motion.tr key={branch.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <td>{branch.id}</td>
      <td>{branch.name}</td>
      <td>{branch.location || 'N/A'}</td>
      <td>
        <span className={`badge ${branch.is_active ? 'active' : 'inactive'}`}>
          {branch.is_active ? 'Active' : 'Inactive'}
        </span>
      </td>
    </motion.tr>
  );

  const renderTeamRow = (team) => (
    <motion.tr key={team.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <td>{team.id}</td>
      <td>{team.name}</td>
      <td>{team.branch_name || `Branch ${team.branch_id}`}</td>
      <td>
        <span className={`badge ${team.is_active ? 'active' : 'inactive'}`}>
          {team.is_active ? 'Active' : 'Inactive'}
        </span>
      </td>
    </motion.tr>
  );

  const renderUserRow = (user) => (
    <motion.tr key={user.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <td>{user.id}</td>
      <td>{user.full_name}</td>
      <td>{user.email}</td>
      <td>{user.role || 'Employee'}</td>
      <td>
        <span className={`badge ${user.status === 'Active' ? 'active' : 'inactive'}`}>
          {user.status || 'Inactive'}
        </span>
      </td>
    </motion.tr>
  );

  const renderTaskRow = (task) => (
    <motion.tr key={task.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <td>{task.id}</td>
      <td className="task-title">{task.title}</td>
      <td>{task.state}</td>
      <td>{task.priority}</td>
      <td>{task.assigned_to || 'Unassigned'}</td>
    </motion.tr>
  );

  const getTableHeaders = () => {
    if (type === 'branches') return ['ID', 'Name', 'Location', 'Status'];
    if (type === 'teams') return ['ID', 'Name', 'Branch', 'Status'];
    if (type === 'users') return ['ID', 'Name', 'Email', 'Role', 'Status'];
    if (type?.includes('tasks')) return ['ID', 'Title', 'State', 'Priority', 'Assigned To'];
    return [];
  };

  const renderRows = () => {
    if (type === 'branches') return filteredData.map(renderBranchRow);
    if (type === 'teams') return filteredData.map(renderTeamRow);
    if (type === 'users') return filteredData.map(renderUserRow);
    if (type?.includes('tasks')) return filteredData.map(renderTaskRow);
    return [];
  };

  return (
    <motion.div
      className="dashboard-details"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
    >
      <div className="details-header">
        <button className="back-btn" onClick={() => navigate(-1)}>
          ← Back
        </button>
        <h1>{getTitle()}</h1>
        <div className="details-count">
          <span className="total-count">{filteredData.length}</span>
        </div>
      </div>

      <div className="details-controls">
        <input
          type="text"
          placeholder="Search..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="search-input"
        />
      </div>

      {loading && (
        <div className="loading">
          <div className="spinner"></div>
          <p>Loading...</p>
        </div>
      )}

      {error && (
        <div className="alert alert-error">{error}</div>
      )}

      {!loading && !error && filteredData.length === 0 && (
        <div className="empty-state">
          <p>No data found</p>
        </div>
      )}

      {!loading && !error && filteredData.length > 0 && (
        <motion.div
          className="table-wrapper"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <table className="details-table">
            <thead>
              <tr>
                {getTableHeaders().map((header, idx) => (
                  <th key={idx}>{header}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {renderRows()}
            </tbody>
          </table>
        </motion.div>
      )}
    </motion.div>
  );
};

export default DashboardDetails;
