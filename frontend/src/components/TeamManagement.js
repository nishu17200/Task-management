import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatDate } from '../utils/dateUtils';
import { hasAdminAccess } from '../utils/roleHelper';
import '../styles/team-management.css';

// Removed hardcoded BRANCH_OPTIONS - use branches from API instead

const TeamManagement = () => {
  const { user, token } = useAuth();
  const teamFormRef = useRef(null);
  const [allTeams, setAllTeams] = useState([]);
  const [teams, setTeams] = useState([]);
  const [branches, setBranches] = useState([]);
  const [teamUsers, setTeamUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [showEditForm, setShowEditForm] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    branch_id: '',
    team_lead_id: '',
    is_active: true,
  });
  const [loadingTeamUsers, setLoadingTeamUsers] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');

  // Filters
  const [filterBranch, setFilterBranch] = useState('all');
  const [filterTeamName, setFilterTeamName] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');

  // Team Details Modal
  const [selectedTeam, setSelectedTeam] = useState(null);
  const [teamDetails, setTeamDetails] = useState(null);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [loadingDetails, setLoadingDetails] = useState(false);

  useEffect(() => {
    if (token) {
      Promise.all([
        fetchTeams(),
        fetchBranches(),
      ]);
    }
  }, [token]);

  // Apply filters whenever data or filters change
  useEffect(() => {
    applyFilters();
  }, [allTeams, filterBranch, filterTeamName, filterStatus]);

  const fetchTeams = async () => {
    try {
      const response = await fetch('http://localhost:8000/api/teams', {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to fetch teams');
      }

      const data = await response.json();
      const teamsData = Array.isArray(data) ? data : data.items || data.data || [];
      setAllTeams(teamsData);
      setError(null);
    } catch (err) {
      setError(err.message || 'Failed to load teams');
      console.error('Error fetching teams:', err);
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

      if (!response.ok) {
        throw new Error('Failed to fetch branches');
      }

      const data = await response.json();
      setBranches(data);
    } catch (err) {
      console.error('Error fetching branches:', err);
    }
  };

  const fetchTeamUsers = async (branchId, teamId) => {
    if (!branchId || !teamId) {
      setTeamUsers([]);
      return;
    }

    setLoadingTeamUsers(true);
    try {
      const response = await fetch(
        `http://localhost:8000/api/teams/team-users?branch_id=${branchId}&team_id=${teamId}`,
        {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        }
      );

      if (response.ok) {
        const data = await response.json();
        setTeamUsers(Array.isArray(data) ? data : data.items || data.data || []);
      } else {
        setTeamUsers([]);
      }
    } catch (err) {
      console.error('Error fetching team users:', err);
      setTeamUsers([]);
    } finally {
      setLoadingTeamUsers(false);
    }
  };

  const fetchTeamDetails = async (teamId) => {
    setLoadingDetails(true);
    try {
      const response = await fetch(`http://localhost:8000/api/teams/${teamId}/details`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (response.ok) {
        const data = await response.json();
        const details = data || {};
        const teamInfo = details.team || {};
        const summary = details.summary || { total_members: 0, active_members: 0, inactive_members: 0 };
        const membersList = Array.isArray(details.members) ? details.members : [];

        setTeamDetails({
          team: teamInfo,
          summary,
          members: membersList,
        });
      } else {
        setError('Failed to load team details');
        setTeamDetails(null);
      }
    } catch (err) {
      console.error('Error fetching team details:', err);
      setError('Failed to load team details');
      setTeamDetails(null);
    } finally {
      setLoadingDetails(false);
    }
  };

  const handleViewTeamDetails = (team) => {
    setSelectedTeam(team);
    setShowDetailsModal(true);
    fetchTeamDetails(team.id);
  };

  const applyFilters = () => {
    let filtered = [...allTeams];

    // Debug logging
    console.log('Applying filters...');
    console.log('filterBranch:', filterBranch, 'type:', typeof filterBranch);
    console.log('branches:', branches.map(b => ({ id: b.id, name: b.name })));
    console.log('allTeams sample:', allTeams.slice(0, 2).map(t => ({ id: t.id, name: t.name, branch_id: t.branch_id, branch_name: t.branch_name })));

    // Filter by branch
    if (filterBranch !== 'all') {
      const branchId = parseInt(filterBranch);
      filtered = filtered.filter(t => t.branch_id === branchId);
      console.log('After branch filter:', filtered.length, 'teams. Branch ID:', branchId);
    }

    // Filter by team name
    if (filterTeamName !== 'all') {
      filtered = filtered.filter(t => t.name === filterTeamName);
    }

    // Filter by status
    if (filterStatus === 'active') {
      filtered = filtered.filter(t => t.is_active === true);
    } else if (filterStatus === 'inactive') {
      filtered = filtered.filter(t => t.is_active === false);
    }

    console.log('Final filtered teams:', filtered.map(t => ({ id: t.id, name: t.name, branch_id: t.branch_id })));
    setTeams(filtered);
  };

  const resetFormData = () => {
    setFormData({
      name: '',
      branch_id: '',
      team_lead_id: '',
      is_active: true,
    });
    setTeamUsers([]);
  };

  const handleCreateClick = () => {
    resetFormData();
    setEditingId(null);
    setShowEditForm(true);
    setError(null);
  };

  const scrollToTeamForm = () => {
    window.setTimeout(() => {
      teamFormRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, 0);
  };

  const handleEditClick = (team) => {
    setFormData({
      name: team.name,
      branch_id: team.branch_id || '',
      team_lead_id: team.team_lead_id || '',
      is_active: team.is_active,
    });
    setEditingId(team.id);
    setShowEditForm(true);
    scrollToTeamForm();

    if (team.branch_id && team.id) {
      fetchTeamUsers(team.branch_id, team.id);
    }
  };

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    const newFormData = {
      ...formData,
      [name]: type === 'checkbox' ? checked : value,
    };
    setFormData(newFormData);

    if (name === 'branch_id') {
      newFormData.team_lead_id = '';
      setFormData(newFormData);
      if (editingId && value) {
        fetchTeamUsers(parseInt(value), editingId);
      } else {
        setTeamUsers([]);
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    if (!formData.branch_id) {
      setError('Branch is required');
      setSubmitting(false);
      return;
    }

    try {
      const payload = {
        name: formData.name.trim(),
        branch_id: parseInt(formData.branch_id),
        is_active: formData.is_active,
      };

      if (!payload.name) {
        throw new Error('Team name is required');
      }

      if (editingId && formData.team_lead_id) {
        payload.team_lead_id = parseInt(formData.team_lead_id);
      } else if (editingId) {
        payload.team_lead_id = 0;
      } else if (formData.team_lead_id) {
        payload.team_lead_id = parseInt(formData.team_lead_id);
      }

      const isEditing = Boolean(editingId);
      const response = await fetch(
        isEditing
          ? `http://localhost:8000/api/teams/${editingId}`
          : 'http://localhost:8000/api/teams',
        {
          method: isEditing ? 'PUT' : 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || `Failed to ${isEditing ? 'update' : 'create'} team`);
      }

      setSuccessMessage(`Team ${isEditing ? 'updated' : 'created'} successfully!`);
      setTimeout(() => setSuccessMessage(''), 3000);

      setShowEditForm(false);
      setEditingId(null);
      resetFormData();
      fetchTeams();
      if (showDetailsModal && isEditing) {
        fetchTeamDetails(editingId);
      }
    } catch (err) {
      setError(err.message || 'Failed to save team');
      console.error('Error submitting team:', err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCloseForm = () => {
    setShowEditForm(false);
    setEditingId(null);
    resetFormData();
  };

  const handleStatusToggle = async (teamId, currentStatus) => {
    try {
      const response = await fetch(`http://localhost:8000/api/teams/${teamId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({ is_active: !currentStatus }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || 'Failed to update team status');
      }

      setSuccessMessage('Team status updated successfully!');
      setTimeout(() => setSuccessMessage(''), 3000);
      fetchTeams();
    } catch (err) {
      setError(err.message || 'Failed to update team status');
      console.error('Error updating status:', err);
    }
  };

  const handleDeleteTeam = async (team) => {
    const confirmed = window.confirm(
      `Delete team "${team.name}"? Assigned users will be removed from this team.`
    );
    if (!confirmed) return;

    try {
      const response = await fetch(`http://localhost:8000/api/teams/${team.id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.detail || 'Failed to delete team');
      }

      setSuccessMessage(data.message || 'Team deleted successfully!');
      setTimeout(() => setSuccessMessage(''), 3000);
      if (editingId === team.id) {
        setShowEditForm(false);
        setEditingId(null);
      }
      if (selectedTeam?.id === team.id) {
        setShowDetailsModal(false);
        setSelectedTeam(null);
        setTeamDetails(null);
      }
      fetchTeams();
    } catch (err) {
      setError(err.message || 'Failed to delete team');
      console.error('Error deleting team:', err);
    }
  };

  if (!hasAdminAccess(user)) {
    return (
      <motion.div
        className="team-management-container"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.5 }}
      >
        <div className="access-denied">
          <h2>Access Denied</h2>
          <p>You do not have permission to manage teams.</p>
        </div>
      </motion.div>
    );
  }

  const teamNameOptions = Array.from(new Set(allTeams.map(team => team.name).filter(Boolean))).sort();

  return (
    <motion.div
      className="team-management-container"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
    >
      <div className="team-header">
        <h1>Team Management</h1>
        <button type="button" className="btn-create-team" onClick={handleCreateClick}>
          + Create Team
        </button>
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

      {/* Filters Section */}
      <motion.div
        className="filters-section"
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
      >
        <div className="filter-group">
          <label htmlFor="filter-branch">Branch:</label>
          <select
            id="filter-branch"
            value={filterBranch}
            onChange={(e) => setFilterBranch(e.target.value)}
            className="filter-select"
          >
            <option value="all">All Branches</option>
            {branches.map((branch) => (
              <option key={branch.id} value={String(branch.id)}>
                {branch.name}
              </option>
            ))}
          </select>
        </div>

        <div className="filter-group">
          <label htmlFor="filter-team-name">Team Name:</label>
          <select
            id="filter-team-name"
            value={filterTeamName}
            onChange={(e) => setFilterTeamName(e.target.value)}
            className="filter-select"
          >
            <option value="all">All Teams</option>
            {teamNameOptions.map(name => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
        </div>

        <div className="filter-group">
          <label htmlFor="filter-status">Status:</label>
          <select
            id="filter-status"
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="filter-select"
          >
            <option value="all">All</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
      </motion.div>

      {showEditForm && (
        <motion.div
          ref={teamFormRef}
          className="create-form-container"
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -20 }}
        >
          <h2>{editingId ? 'Edit Team' : 'Create Team'}</h2>
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label htmlFor="branch_id">Branch *</label>
              <select
                id="branch_id"
                name="branch_id"
                value={formData.branch_id}
                onChange={handleInputChange}
                required
              >
                <option value="">Select a branch</option>
                {branches.map(branch => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="team_name">Team Name</label>
              <input
                type="text"
                id="team_name"
                name="name"
                value={formData.name}
                onChange={handleInputChange}
                required
                placeholder="Enter team name"
              />
            </div>

            <div className="form-group">
              <label htmlFor="team_lead_id">Team Lead (Optional)</label>
              {editingId ? (
                <>
                  <select
                    id="team_lead_id"
                    name="team_lead_id"
                    value={formData.team_lead_id}
                    onChange={handleInputChange}
                    disabled={!formData.branch_id || loadingTeamUsers}
                  >
                    <option value="">
                      {!formData.branch_id
                        ? 'Select branch first'
                        : loadingTeamUsers
                        ? 'Loading...'
                        : 'Select Team Lead (Optional)'}
                    </option>
                    {teamUsers.length === 0 && formData.branch_id && !loadingTeamUsers ? (
                      <option disabled>No active users found in this branch</option>
                    ) : (
                      teamUsers.map(user => (
                        <option key={user.id} value={user.id}>
                          {user.full_name} - {user.role === 'Team Lead' ? 'Team Lead' : 'Employee'}
                          {user.team_name && user.team_id !== editingId ? ` (${user.team_name})` : ''}
                        </option>
                      ))
                    )}
                  </select>
                  {formData.branch_id && teamUsers.length > 0 && !loadingTeamUsers && (
                    <small style={{ color: '#00ffff' }}>
                      {teamUsers.find(u => u.id === parseInt(formData.team_lead_id))?.role === 'Employee'
                        ? 'Selected employee will be promoted to Team Lead and attached to this team.'
                        : 'Selected user is already a Team Lead.'}
                    </small>
                  )}
                </>
              ) : (
                <>
                  <input
                    type="text"
                    id="team_lead_id"
                    value="Assign after creating the team"
                    readOnly
                    className="read-only-field"
                  />
                  <small>Create the team first, then edit it to assign Team Lead from team employees.</small>
                </>
              )}
            </div>

            <div className="form-group checkbox">
              <label htmlFor="is_active">
                <input
                  type="checkbox"
                  id="is_active"
                  name="is_active"
                  checked={formData.is_active}
                  onChange={handleInputChange}
                />
                Active
              </label>
            </div>

            <div className="form-buttons">
              <motion.button
                type="submit"
                className="btn-submit"
                disabled={submitting}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
              >
                {submitting ? 'Saving...' : editingId ? 'Update Team' : 'Create Team'}
              </motion.button>
              <motion.button
                type="button"
                className="btn-cancel"
                onClick={handleCloseForm}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
              >
                Cancel
              </motion.button>
            </div>
          </form>
        </motion.div>
      )}

      {/* Teams Table */}
      <div className="teams-table-container">
        {loading ? (
          <div className="loading">Loading teams...</div>
        ) : teams.length === 0 ? (
          <div className="no-data">No teams found</div>
        ) : (
          <table className="teams-table">
            <thead>
              <tr>
                <th>Team Name</th>
                <th>Branch</th>
                <th>Team Lead</th>
                <th>Status</th>
                <th>Created At</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {teams.map((team) => (
                <motion.tr
                  key={team.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.3 }}
                  className={!team.is_active ? 'inactive' : ''}
                >
                  <td>
                    <span
                      className="team-name-clickable"
                      onClick={() => handleViewTeamDetails(team)}
                      title="Click to view team details"
                    >
                      {team.name}
                    </span>
                  </td>
                  <td>{team.branch_name || 'N/A'}</td>
                  <td>{team.team_lead_name || 'N/A'}</td>
                  <td>
                    <span className={`status-badge ${team.is_active ? 'active' : 'inactive'}`}>
                      {team.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td>{formatDate(team.created_at)}</td>
                  <td className="actions">
                    <div className="team-action-buttons">
                    <motion.button
                      type="button"
                      className="btn-edit"
                      onClick={() => handleEditClick(team)}
                      whileHover={{ scale: 1.1 }}
                      whileTap={{ scale: 0.9 }}
                      title="Edit team"
                    >
                      ✏️
                    </motion.button>
                    <motion.button
                      type="button"
                      className="btn-delete"
                      onClick={() => handleDeleteTeam(team)}
                      whileHover={{ scale: 1.1 }}
                      whileTap={{ scale: 0.9 }}
                      title="Delete team"
                      aria-label={`Delete ${team.name}`}
                    >
                      <Trash2 size={16} strokeWidth={2.4} />
                    </motion.button>
                    <motion.button
                      type="button"
                      className={`btn-status ${team.is_active ? 'deactivate' : 'activate'}`}
                      onClick={() => handleStatusToggle(team.id, team.is_active)}
                      whileHover={{ scale: 1.1 }}
                      whileTap={{ scale: 0.9 }}
                      title={team.is_active ? 'Deactivate' : 'Activate'}
                    >
                      {team.is_active ? '🔴' : '🟢'}
                    </motion.button>
                    </div>
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Team Details Modal */}
      {showDetailsModal && (
        <motion.div
          className="modal-overlay"
          onClick={() => setShowDetailsModal(false)}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            className="modal-content"
            onClick={(e) => e.stopPropagation()}
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
          >
            <div className="modal-header">
              <h2>Team Details</h2>
              <button
                className="close-btn"
                onClick={() => setShowDetailsModal(false)}
                title="Close"
              >
                ✕
              </button>
            </div>

            {loadingDetails ? (
              <div className="loading">Loading team details...</div>
            ) : teamDetails ? (
              <div className="modal-body">
                {/* Team Summary */}
                <div className="team-summary">
                  <div className="summary-row">
                    <label>Team Name:</label>
                    <span>{teamDetails.team.name || 'N/A'}</span>
                  </div>
                  <div className="summary-row">
                    <label>Branch:</label>
                    <span>{teamDetails.team.branch_name || 'N/A'}</span>
                  </div>
                  <div className="summary-row">
                    <label>Team Lead:</label>
                    <span>{teamDetails.team.team_lead_name || 'N/A'}</span>
                  </div>
                  <div className="summary-row">
                    <label>Status:</label>
                    <span>{teamDetails.team.is_active ? 'Active' : 'Inactive'}</span>
                  </div>
                  <div className="summary-row">
                    <label>Total Members:</label>
                    <span>{teamDetails.summary.total_members || 0}</span>
                  </div>
                  <div className="summary-row">
                    <label>Active Members:</label>
                    <span>{teamDetails.summary.active_members || 0}</span>
                  </div>
                  <div className="summary-row">
                    <label>Inactive Members:</label>
                    <span>{teamDetails.summary.inactive_members || 0}</span>
                  </div>
                </div>

                {/* Members Table */}
                <div className="members-section">
                  <h3>Team Members</h3>
                  {teamDetails.members && teamDetails.members.length > 0 ? (
                    <table className="members-table">
                      <thead>
                        <tr>
                          <th>Name</th>
                          <th>Email</th>
                          <th>Role</th>
                          <th>Status</th>
                          <th>Created At</th>
                        </tr>
                      </thead>
                      <tbody>
                        {teamDetails.members.map((member) => (
                          <tr key={member.id}>
                            <td>{member.full_name}</td>
                            <td>{member.email}</td>
                            <td>
                              <span className={`role-badge ${member.role === 'Team Lead' ? 'team-lead' : 'employee'}`}>
                                {member.role === 'Team Lead' ? 'Team Lead' : 'Employee'}
                              </span>
                            </td>
                            <td>
                              <span className={`status-badge ${member.status === 'Active' ? 'active' : 'inactive'}`}>
                                {member.status}
                              </span>
                            </td>
                            <td>{new Date(member.created_at).toLocaleDateString()}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <p className="no-members">No users found in this team</p>
                  )}
                </div>
              </div>
            ) : (
              <div className="error-loading">Failed to load team details</div>
            )}
          </motion.div>
        </motion.div>
      )}
    </motion.div>
  );
};

export default TeamManagement;
