import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { formatDate } from '../utils/dateUtils';
import { hasAdminAccess } from '../utils/roleHelper';
import '../styles/branch-management.css';

const BranchManagement = () => {
  const { user, token } = useAuth();
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState({ name: '', code: '', is_active: true });
  const [submitting, setSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');

  // Fetch all branches when token is available
  useEffect(() => {
    if (token) {
      fetchBranches();
    }
  }, [token]);

  const fetchBranches = async () => {
    try {
      setLoading(true);
      const response = await fetch('http://localhost:8000/api/branches/', {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to fetch branches');
      }

      const data = await response.json();
      setBranches(data);
      setError(null);
    } catch (err) {
      setError(err.message || 'Failed to load branches');
      console.error('Error fetching branches:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateClick = () => {
    setFormData({ name: '', code: '', is_active: true });
    setEditingId(null);
    setShowCreateForm(!showCreateForm);
  };

  const handleEditClick = (branch) => {
    setFormData({
      name: branch.name,
      code: branch.code || '',
      is_active: branch.is_active,
    });
    setEditingId(branch.id);
    setShowCreateForm(true);
  };

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const url = editingId
        ? `http://localhost:8000/api/branches/${editingId}`
        : 'http://localhost:8000/api/branches/';

      const method = editingId ? 'PUT' : 'POST';

      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(formData),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || `Failed to ${editingId ? 'update' : 'create'} branch`);
      }

      setSuccessMessage(`Branch ${editingId ? 'updated' : 'created'} successfully!`);
      setTimeout(() => setSuccessMessage(''), 3000);

      setShowCreateForm(false);
      setEditingId(null);
      fetchBranches();
    } catch (err) {
      setError(err.message || `Failed to ${editingId ? 'update' : 'create'} branch`);
      console.error('Error submitting branch:', err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusToggle = async (branchId, currentStatus) => {
    try {
      const response = await fetch(`http://localhost:8000/api/branches/${branchId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({ is_active: !currentStatus }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || 'Failed to update branch status');
      }

      setSuccessMessage('Branch status updated successfully!');
      setTimeout(() => setSuccessMessage(''), 3000);
      fetchBranches();
    } catch (err) {
      setError(err.message || 'Failed to update branch status');
      console.error('Error updating status:', err);
    }
  };

  if (!hasAdminAccess(user)) {
    return (
      <motion.div
        className="branch-management-container"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.5 }}
      >
        <div className="access-denied">
          <h2>Access Denied</h2>
          <p>You do not have permission to manage branches.</p>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      className="branch-management-container"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
    >
      <div className="branch-header">
        <h1>🏢 Branch Management</h1>
        <motion.button
          className="btn-create-branch"
          onClick={handleCreateClick}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
        >
          {showCreateForm ? '✕ Cancel' : '+ Create Branch'}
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
          ⚠️ {error}
        </motion.div>
      )}

      {showCreateForm && (
        <motion.div
          className="create-form-container"
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -20 }}
        >
          <h2>{editingId ? 'Edit Branch' : 'Create New Branch'}</h2>
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label htmlFor="name">Branch Name *</label>
              <input
                type="text"
                id="name"
                name="name"
                value={formData.name}
                onChange={handleInputChange}
                placeholder="e.g., Delhi"
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="code">Branch Code (Optional)</label>
              <input
                type="text"
                id="code"
                name="code"
                value={formData.code}
                onChange={handleInputChange}
                placeholder="e.g., DLH"
              />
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
                {submitting ? 'Saving...' : editingId ? 'Update Branch' : 'Create Branch'}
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

      <div className="branches-table-container">
        {loading ? (
          <div className="loading">Loading branches...</div>
        ) : branches.length === 0 ? (
          <div className="no-data">No branches found</div>
        ) : (
          <table className="branches-table">
            <thead>
              <tr>
                <th>Branch Name</th>
                <th>Branch Code</th>
                <th>Status</th>
                <th>Created At</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {branches.map((branch) => (
                <motion.tr
                  key={branch.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.3 }}
                  className={!branch.is_active ? 'inactive' : ''}
                >
                  <td>{branch.name}</td>
                  <td>{branch.code || 'N/A'}</td>
                  <td>
                    <span className={`status-badge ${branch.is_active ? 'active' : 'inactive'}`}>
                      {branch.is_active ? '✓ Active' : '✕ Inactive'}
                    </span>
                  </td>
                  <td>{formatDate(branch.created_at)}</td>
                  <td className="actions">
                    <motion.button
                      className="btn-edit"
                      onClick={() => handleEditClick(branch)}
                      whileHover={{ scale: 1.1 }}
                      whileTap={{ scale: 0.9 }}
                      title="Edit branch"
                    >
                      ✏️
                    </motion.button>
                    <motion.button
                      className={`btn-status ${branch.is_active ? 'deactivate' : 'activate'}`}
                      onClick={() => handleStatusToggle(branch.id, branch.is_active)}
                      whileHover={{ scale: 1.1 }}
                      whileTap={{ scale: 0.9 }}
                      title={branch.is_active ? 'Deactivate' : 'Activate'}
                    >
                      {branch.is_active ? '🔴' : '🟢'}
                    </motion.button>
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

export default BranchManagement;
