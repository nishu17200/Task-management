import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import '../styles/branch-management.css';

const BranchTeams = () => {
  const { token, user } = useAuth();
  const [myBranch, setMyBranch] = useState(null);
  const [teams, setTeams] = useState([]);
  const [teamLeads, setTeamLeads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [editingTeam, setEditingTeam] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    team_lead_id: null,
    is_active: true,
  });

  useEffect(() => {
    fetchMyBranch();
    fetchTeams();
  }, []);

  const fetchMyBranch = async () => {
    try {
      const response = await fetch('http://localhost:8000/api/branch-manager/my-branch', {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (response.ok) {
        const data = await response.json();
        setMyBranch(data);
      } else {
        setError('Unable to load branch information');
      }
    } catch (err) {
      console.error('Error fetching my branch:', err);
      setError('Failed to load branch');
    }
  };

  const fetchTeams = async () => {
    try {
      const response = await fetch('http://localhost:8000/api/branch-manager/teams', {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to fetch teams');
      }

      const data = await response.json();
      setTeams(data || []);
      setError(null);
    } catch (err) {
      setError(err.message || 'Failed to load teams');
      console.error('Error fetching teams:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchTeamLeads = async (teamId) => {
    try {
      const response = await fetch(
        `http://localhost:8000/api/branch-manager/team-lead-options?team_id=${teamId}`,
        {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        }
      );

      if (response.ok) {
        const data = await response.json();
        setTeamLeads(Array.isArray(data) ? data : data.items || data.data || []);
      } else {
        setTeamLeads([]);
      }
    } catch (err) {
      console.error('Error fetching team lead options:', err);
      setTeamLeads([]);
    }
  };

  const handleOpenModal = (team = null) => {
    if (team) {
      setEditingTeam(team);
      setFormData({
        name: team.name,
        team_lead_id: team.team_lead_id || null,
        is_active: team.is_active,
      });
      // Fetch team leads for this specific team
      fetchTeamLeads(team.id);
    } else {
      setEditingTeam(null);
      setFormData({
        name: '',
        team_lead_id: null,
        is_active: true,
      });
      // For new teams, disable team lead dropdown until team is created
      setTeamLeads([]);
    }
    setShowModal(true);
  };

  const handleCloseModal = () => {
    setShowModal(false);
    setEditingTeam(null);
    setFormData({
      name: '',
      team_lead_id: null,
      is_active: true,
    });
  };

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : (type === 'number' ? (value ? parseInt(value) : null) : value)
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      const url = editingTeam
        ? `http://localhost:8000/api/branch-manager/teams/${editingTeam.id}`
        : 'http://localhost:8000/api/branch-manager/teams';

      const method = editingTeam ? 'PUT' : 'POST';

      const response = await fetch(url, {
        method,
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(formData),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || 'Failed to save team');
      }

      await fetchTeams();
      handleCloseModal();
    } catch (err) {
      setError(err.message || 'Failed to save team');
    }
  };

  const handleStatusChange = async (team) => {
    try {
      const response = await fetch(`http://localhost:8000/api/branch-manager/teams/${team.id}/status`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ is_active: !team.is_active }),
      });

      if (!response.ok) {
        throw new Error('Failed to update team status');
      }

      await fetchTeams();
    } catch (err) {
      setError(err.message || 'Failed to update team status');
    }
  };

  const handleDeleteTeam = async (team) => {
    const confirmed = window.confirm(
      `Delete team "${team.name}"? Assigned users will be removed from this team.`
    );
    if (!confirmed) return;

    try {
      const response = await fetch(`http://localhost:8000/api/branch-manager/teams/${team.id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.detail || 'Failed to delete team');
      }

      await fetchTeams();
      setError(null);
    } catch (err) {
      setError(err.message || 'Failed to delete team');
    }
  };

  if (loading) {
    return (
      <motion.div
        className="management-container"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.5 }}
      >
        <div className="loading">Loading branch teams...</div>
      </motion.div>
    );
  }

  return (
    <motion.div
      className="management-container branch-teams-page"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
    >
      <div className="management-header">
        <h1>👥 Branch Teams</h1>
        <p>Manage teams in your branch</p>
      </div>

      {error && (
        <motion.div
          className="error-banner"
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
        >
          {error}
        </motion.div>
      )}

      <div className="management-controls">
        <button className="btn btn-primary" onClick={() => handleOpenModal()}>
          ➕ Create Team
        </button>
      </div>

      {teams.length === 0 ? (
        <div className="no-data">
          <p>No branch teams found</p>
        </div>
      ) : (
        <div className="table-wrapper">
          <table className="management-table">
            <thead>
              <tr>
                <th>Team Name</th>
                <th>Team Lead</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {teams.map((team) => (
                <tr key={team.id}>
                  {/* Column 1: Team Name */}
                  <td>{team.name}</td>

                  {/* Column 2: Team Lead */}
                  <td>{team.team_lead_name || 'Unassigned'}</td>

                  {/* Column 3: Status Badge ONLY */}
                  <td className="status-cell">
                    <span className={`status-badge status-${team.is_active ? 'active' : 'inactive'}`}>
                      {team.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>

                  {/* Column 4: Actions ONLY */}
                  <td className="actions-cell">
                    <div className="action-buttons">
                      <button
                        type="button"
                        className="edit-button"
                        onClick={() => handleOpenModal(team)}
                        title="Edit team"
                      >
                        ✏️ Edit
                      </button>
                      <button
                        type="button"
                        className="delete-button"
                        onClick={() => handleDeleteTeam(team)}
                        title="Delete team"
                      >
                        Delete
                      </button>
                      <button
                        type="button"
                        className={`deactivate-button ${team.is_active ? '' : 'activate'}`}
                        onClick={() => handleStatusChange(team)}
                        title={team.is_active ? 'Deactivate team' : 'Activate team'}
                      >
                        {team.is_active ? '⏸️ Deactivate' : '▶️ Activate'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showModal && (
        <motion.div
          className="modal-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={handleCloseModal}
        >
          <motion.div
            className="modal-content"
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h2>{editingTeam ? 'Edit Team' : 'Create Team'}</h2>
              <button className="close-btn" onClick={handleCloseModal}>✕</button>
            </div>

            <form onSubmit={handleSubmit} className="modal-form">
              <div className="form-group">
                <label>Branch</label>
                <input
                  type="text"
                  value={myBranch?.branch_name || user?.branch_name || 'Your Branch'}
                  disabled
                  className="form-input"
                  style={{ backgroundColor: '#f0f0f0', cursor: 'not-allowed' }}
                />
                <small>Your branch is automatically assigned</small>
              </div>

              <div className="form-group">
                <label>Team Name *</label>
                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={handleInputChange}
                  placeholder="Enter team name"
                  className="form-input"
                  required
                />
                {editingTeam && <small>You can rename this team anytime.</small>}
              </div>

              <div className="form-group">
                <label>Team Lead</label>
                {!editingTeam ? (
                  <>
                    <input
                      type="text"
                      value="Assign after creating the team"
                      disabled
                      className="form-input"
                      style={{ backgroundColor: '#f0f0f0', cursor: 'not-allowed' }}
                    />
                    <small style={{ color: '#666' }}>
                      Create the team first, then edit it to assign Team Lead from team employees.
                    </small>
                  </>
                ) : (
                  <>
                    <select
                      name="team_lead_id"
                      value={formData.team_lead_id || ''}
                      onChange={handleInputChange}
                      className="form-input"
                    >
                      <option value="">-- Select Team Lead (Optional) --</option>
                      {teamLeads.length === 0 ? (
                        <option disabled>No employees found in this team</option>
                      ) : (
                        teamLeads.map((lead) => (
                          <option key={lead.id} value={lead.id}>
                            {lead.full_name} — {lead.role_display}
                          </option>
                        ))
                      )}
                    </select>
                    {formData.team_lead_id &&
                      teamLeads.find(lead => lead.id === formData.team_lead_id)?.status === 'Active' &&
                      teamLeads.find(lead => lead.id === formData.team_lead_id)?.role_display &&
                      <small style={{color: '#00ffff'}}>
                        {teamLeads.find(lead => lead.id === formData.team_lead_id)?.role_display === 'Employee'
                          ? 'Selected employee will be promoted to Team Lead for this team.'
                          : 'Selected user is already a Team Lead.'}
                      </small>
                    }
                    <small>Active users from your branch are shown. Selecting an employee promotes them to Team Lead.</small>
                  </>
                )}
              </div>

              <div className="form-group">
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    name="is_active"
                    checked={formData.is_active}
                    onChange={handleInputChange}
                  />
                  <span>Active</span>
                </label>
              </div>

              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={handleCloseModal}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  {editingTeam ? 'Update' : 'Create'} Team
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </motion.div>
  );
};

export default BranchTeams;
