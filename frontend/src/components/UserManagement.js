import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { formatDate } from '../utils/dateUtils';
import { hasAdminAccess } from '../utils/roleHelper';
import '../styles/admin.css';

const UserManagement = () => {
  const { user, token } = useAuth();
  const [users, setUsers] = useState([]);
  const [branches, setBranches] = useState([]);
  const [teams, setTeams] = useState([]);
  const [filteredTeams, setFilteredTeams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState({
    full_name: '',
    email: '',
    password: '',
    role: 'Employee',
    branch_id: '',
    team_id: '',
    status: 'Active',
    hr_access: false,
  });
  const [submitting, setSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');

  // Filter states
  const [filterName, setFilterName] = useState('');
  const [filterBranch, setFilterBranch] = useState('');
  const [filterTeam, setFilterTeam] = useState('');

  useEffect(() => {
    if (token) {
      Promise.all([
        fetchUsers(),
        fetchBranches(),
        fetchTeams(),
      ]);
    }
  }, [token]);

  const fetchUsers = async () => {
    try {
      const response = await fetch('http://localhost:8000/api/users/', {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to fetch users');
      }

      const data = await response.json();
      setUsers(data);
      setError(null);
    } catch (err) {
      setError(err.message || 'Failed to load users');
      console.error('Error fetching users:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchBranches = async () => {
    try {
      const response = await fetch('http://localhost:8000/api/branches/active', {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (response.ok) {
        const data = await response.json();
        // Deduplicate branches by ID at source
        const uniqueBranches = Array.from(
          new Map(data.map(branch => [branch.id, branch])).values()
        );
        setBranches(uniqueBranches);
      }
    } catch (err) {
      console.error('Error fetching branches:', err);
    }
  };

  const fetchTeams = async () => {
    try {
      const response = await fetch('http://localhost:8000/api/teams/active', {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (response.ok) {
        const data = await response.json();
        // Deduplicate teams by ID at source
        const uniqueTeams = Array.from(
          new Map(data.map(team => [team.id, team])).values()
        );
        setTeams(uniqueTeams);
      }
    } catch (err) {
      console.error('Error fetching teams:', err);
    }
  };

  const handleCreateClick = () => {
    setFormData({
      full_name: '',
      email: '',
      password: '',
      role: 'Employee',
      branch_id: '',
      team_id: '',
      status: 'Active',
      hr_access: false,
    });
    setEditingId(null);
    setShowCreateForm(!showCreateForm);
  };

  const handleEditClick = (userObj) => {
    setFormData({
      full_name: userObj.full_name,
      email: userObj.email,
      password: '',
      role: userObj.role,
      branch_id: userObj.branch_id || '',
      team_id: userObj.team_id || '',
      status: userObj.status,
      hr_access: hasAdminAccess(userObj),
    });
    setEditingId(userObj.id);
    setShowCreateForm(true);

    if (userObj.branch_id) {
      updateFilteredTeams(userObj.branch_id);
    }
  };

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    const fieldValue = type === 'checkbox' ? checked : value;

    if (name === 'role') {
      setFormData(prev => ({
        ...prev,
        [name]: fieldValue,
        branch_id: '',
        team_id: '',
      }));
      setFilteredTeams([]);
      return;
    }

    if (name === 'branch_id') {
      updateFilteredTeams(value);
      setFormData(prev => ({
        ...prev,
        [name]: fieldValue,
        team_id: '',
      }));
      return;
    }

    setFormData(prev => ({
      ...prev,
      [name]: fieldValue,
    }));
  };

  const updateFilteredTeams = (branchId) => {
    if (branchId) {
      const filtered = teams.filter(t => t.branch_id === parseInt(branchId) && t.is_active);
      // Deduplicate by normalized team name
      const uniqueFiltered = Array.from(
        new Map(
          filtered.map(team => [
            team.name.trim().toLowerCase(),
            { ...team, name: team.name.trim() }
          ])
        ).values()
      ).sort((a, b) => a.name.localeCompare(b.name));
      setFilteredTeams(uniqueFiltered);
    } else {
      setFilteredTeams([]);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    if (!formData.full_name || !formData.full_name.trim()) {
      setError('Full name is required');
      setSubmitting(false);
      return;
    }

    if (!formData.email || !formData.email.trim()) {
      setError('Email is required');
      setSubmitting(false);
      return;
    }

    if (!editingId && (!formData.password || !formData.password.trim())) {
      setError('Password is required for new users');
      setSubmitting(false);
      return;
    }

    if (['Branch Manager', 'Team Lead', 'Employee'].includes(formData.role)) {
      if (!formData.branch_id) {
        setError(`Branch is required for ${formData.role}`);
        setSubmitting(false);
        return;
      }
    }

    if (['Team Lead', 'Employee'].includes(formData.role)) {
      if (!formData.team_id) {
        setError(`Team is required for ${formData.role}`);
        setSubmitting(false);
        return;
      }
    }

    try {
      const url = editingId
        ? `http://localhost:8000/api/users/${editingId}`
        : 'http://localhost:8000/api/users/';

      const method = editingId ? 'PUT' : 'POST';

      const payload = {
        full_name: formData.full_name.trim(),
      email: formData.email.trim(),
      role: formData.role,
      status: formData.status,
      is_hr: formData.hr_access,
      is_hr_admin: formData.hr_access,
    };

      if (formData.branch_id) {
        payload.branch_id = parseInt(formData.branch_id);
      }
      if (formData.team_id) {
        payload.team_id = parseInt(formData.team_id);
      }

      if (!editingId || (editingId && formData.password && formData.password.trim())) {
        payload.password = formData.password;
      }

      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || `Failed to ${editingId ? 'update' : 'create'} user`);
      }

      setSuccessMessage(`User ${editingId ? 'updated' : 'created'} successfully!`);
      setTimeout(() => setSuccessMessage(''), 3000);

      setShowCreateForm(false);
      setEditingId(null);
      fetchUsers();
    } catch (err) {
      setError(err.message || `Failed to ${editingId ? 'update' : 'create'} user`);
      console.error('Error submitting user:', err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusToggle = async (userId, currentStatus) => {
    try {
      const response = await fetch(`http://localhost:8000/api/users/${userId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({ status: currentStatus === 'Active' ? 'Inactive' : 'Active' }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || 'Failed to update user status');
      }

      setSuccessMessage('User status updated successfully!');
      setTimeout(() => setSuccessMessage(''), 3000);
      fetchUsers();
    } catch (err) {
      setError(err.message || 'Failed to update user status');
      console.error('Error updating status:', err);
    }
  };

  const handleDeleteUser = async (userId, userName) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete ${userName}?\n\nThey will no longer be able to log in. This action cannot be undone.`
    );

    if (!confirmed) return;

    try {
      const response = await fetch(`http://localhost:8000/api/users/${userId}/delete`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || 'Failed to delete user');
      }

      setSuccessMessage(`User '${userName}' has been successfully deleted!`);
      setTimeout(() => setSuccessMessage(''), 3000);
      fetchUsers();
    } catch (err) {
      setError(err.message || 'Failed to delete user');
      console.error('Error deleting user:', err);
    }
  };

  if (!hasAdminAccess(user)) {
    return (
      <motion.div
        className="admin-container"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.5 }}
      >
        <div className="access-denied">
          <h2>Access Denied</h2>
          <p>You do not have permission to manage users.</p>
        </div>
      </motion.div>
    );
  }

  const getRoleDisplay = (role) => {
    const roleMap = {
      'ADMIN': 'Admin',
      'BRANCH_MANAGER': 'Branch Manager',
      'TEAM_LEAD': 'Team Lead',
      'EMPLOYEE': 'Employee',
    };
    return roleMap[role] || role;
  };

  return (
    <motion.div
      className="admin-container user-management-container"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
    >
      <div className="admin-header">
        <h1>User Management</h1>
        <motion.button
          className="btn-create"
          onClick={handleCreateClick}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
        >
          {showCreateForm ? 'Cancel' : '+ Create User'}
        </motion.button>
      </div>

      {successMessage && (
        <motion.div
          className="success-message"
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -20 }}
        >
          {successMessage}
        </motion.div>
      )}

      {error && (
        <motion.div
          className="error-message"
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -20 }}
        >
          {error}
        </motion.div>
      )}

      {/* Filter Section */}
      <div className="filter-section">
        <div className="filter-group">
          <label>Name</label>
          <input
            type="text"
            placeholder="Search by name..."
            value={filterName}
            onChange={(e) => setFilterName(e.target.value)}
          />
        </div>

        <div className="filter-group">
          <label>Branch</label>
          <select
            value={filterBranch}
            onChange={(e) => setFilterBranch(e.target.value)}
          >
            <option value="">All Branches</option>
            {branches.map(branch => (
              <option key={branch.id} value={branch.id}>{branch.name}</option>
            ))}
          </select>
        </div>

        <div className="filter-group">
          <label>Team</label>
          <select
            value={filterTeam}
            onChange={(e) => setFilterTeam(e.target.value)}
          >
            <option value="">All Teams</option>
            {Array.from(
              new Map(
                teams
                  .filter(team => !filterBranch || team.branch_id === parseInt(filterBranch))
                  .filter(team => team?.name)
                  .map(team => [
                    team.name.trim().toLowerCase(),
                    { ...team, name: team.name.trim() }
                  ])
              ).values()
            )
            .sort((a, b) => a.name.localeCompare(b.name))
            .map(team => (
              <option key={team.name.toLowerCase()} value={team.id}>{team.name}</option>
            ))}
          </select>
        </div>
      </div>

      {showCreateForm && (
        <motion.div
          className="create-form-container"
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -20 }}
        >
          <h2>{editingId ? 'Edit User' : 'Create New User'}</h2>
          <form onSubmit={handleSubmit}>
            <div className="form-row">
              <div className="form-group">
                <label htmlFor="full_name">Full Name *</label>
                <input
                  type="text"
                  id="full_name"
                  name="full_name"
                  value={formData.full_name}
                  onChange={handleInputChange}
                  placeholder="John Doe"
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="email">Email *</label>
                <input
                  type="email"
                  id="email"
                  name="email"
                  value={formData.email}
                  onChange={handleInputChange}
                  placeholder="john@example.com"
                  required
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="password">Password {editingId ? '(leave empty to keep)' : '*'}</label>
                <input
                  type="password"
                  id="password"
                  name="password"
                  value={formData.password}
                  onChange={handleInputChange}
                  placeholder={editingId ? 'Leave blank to keep current' : 'Password'}
                  required={!editingId}
                />
              </div>

              <div className="form-group">
                <label htmlFor="role">Role *</label>
                <select
                  id="role"
                  name="role"
                  value={formData.role}
                  onChange={handleInputChange}
                  required
                >
                  <option value="Admin">Admin</option>
                  <option value="Branch Manager">Branch Manager</option>
                  <option value="Team Lead">Team Lead</option>
                  <option value="Employee">Employee</option>
                </select>
              </div>
            </div>

            {formData.role !== 'Admin' && (
              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="branch_id">Branch {['Branch Manager', 'Team Lead', 'Employee'].includes(formData.role) ? '*' : ''}</label>
                  <select
                    id="branch_id"
                    name="branch_id"
                    value={formData.branch_id}
                    onChange={handleInputChange}
                    required={['Branch Manager', 'Team Lead', 'Employee'].includes(formData.role)}
                  >
                    <option value="">Select a branch</option>
                    {branches.map(branch => (
                      <option key={branch.id} value={branch.id}>
                        {branch.name}
                      </option>
                    ))}
                  </select>
                </div>

                {['Team Lead', 'Employee'].includes(formData.role) && (
                  <div className="form-group">
                    <label htmlFor="team_id">Team *</label>
                    <select
                      id="team_id"
                      name="team_id"
                      value={formData.team_id}
                      onChange={handleInputChange}
                      disabled={!formData.branch_id}
                      required={['Team Lead', 'Employee'].includes(formData.role)}
                    >
                      <option value="">Select a team</option>
                      {filteredTeams.map(team => (
                        <option key={team.id} value={team.id}>
                          {team.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="status">Status *</label>
                <select
                  id="status"
                  name="status"
                  value={formData.status}
                  onChange={handleInputChange}
                  required
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>

              <div className="form-group checkbox hr-access-checkbox">
                <label htmlFor="hr_access">
                  <input
                    type="checkbox"
                    id="hr_access"
                    name="hr_access"
                    checked={formData.hr_access}
                    onChange={handleInputChange}
                  />
                  HR Access (same as Admin)
                </label>
              </div>
            </div>

            <div className="form-buttons">
              <motion.button
                type="submit"
                className="btn-submit"
                disabled={submitting}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
              >
                {submitting ? 'Saving...' : editingId ? 'Update User' : 'Create User'}
              </motion.button>
              <motion.button
                type="button"
                className="btn-cancel"
                onClick={() => setShowCreateForm(false)}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
              >
                Cancel
              </motion.button>
            </div>
          </form>
        </motion.div>
      )}

      <div className="users-table-container">
        {loading ? (
          <div className="loading">Loading users...</div>
        ) : users.length === 0 ? (
          <div className="no-data">No users found</div>
        ) : (
          <table className="users-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>HR Access</th>
                <th>Branch</th>
                <th>Team</th>
                <th>Status</th>
                <th>Created</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users
                .filter(userObj => {
                  // Filter by name
                  if (filterName && !userObj.full_name.toLowerCase().includes(filterName.toLowerCase())) {
                    return false;
                  }
                  // Filter by branch
                  if (filterBranch && userObj.branch_id !== parseInt(filterBranch)) {
                    return false;
                  }
                  // Filter by team
                  if (filterTeam && userObj.team_id !== parseInt(filterTeam)) {
                    return false;
                  }
                  return true;
                })
                .map((userObj) => (
                  <motion.tr
                    key={userObj.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.3 }}
                    className={userObj.status !== 'Active' ? 'inactive' : ''}
                  >
                    <td>{userObj.full_name}</td>
                    <td>{userObj.email}</td>
                    <td>{getRoleDisplay(userObj.role)}</td>
                    <td>{hasAdminAccess(userObj) ? 'Yes' : 'No'}</td>
                    <td>{userObj.branch_name || 'N/A'}</td>
                    <td>{userObj.team_name || 'N/A'}</td>
                    <td>
                      <span className={`status-badge ${userObj.status === 'Active' ? 'active' : 'inactive'}`}>
                        {userObj.status}
                      </span>
                    </td>
                    <td>{formatDate(userObj.created_at)}</td>
                    <td className="actions">
                      <div className="user-action-buttons">
                      <motion.button
                        type="button"
                        className="btn-edit"
                        onClick={() => handleEditClick(userObj)}
                        whileHover={{ scale: 1.1 }}
                        whileTap={{ scale: 0.9 }}
                        title="Edit user"
                      >
                        ✏️
                      </motion.button>
                      <motion.button
                        type="button"
                        className="btn-status"
                        onClick={() => handleStatusToggle(userObj.id, userObj.status)}
                        whileHover={{ scale: 1.1 }}
                        whileTap={{ scale: 0.9 }}
                        title={userObj.status === 'Active' ? 'Deactivate' : 'Activate'}
                      >
                        {userObj.status === 'Active' ? '🔴' : '🟢'}
                      </motion.button>
                      <motion.button
                        type="button"
                        className="btn-delete"
                        onClick={() => handleDeleteUser(userObj.id, userObj.full_name)}
                        whileHover={{ scale: 1.1 }}
                        whileTap={{ scale: 0.9 }}
                        title="Delete user"
                      >
                        🗑️
                      </motion.button>
                      </div>
                    </td>
                  </motion.tr>
                ))}
            </tbody>
          </table>
        )}
      </div>
    </motion.div>
  );
};

export default UserManagement;
