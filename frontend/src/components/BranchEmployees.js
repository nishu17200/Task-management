import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import '../styles/branch-management.css';

const BranchEmployees = () => {
  const { token, user } = useAuth();
  const [myBranch, setMyBranch] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState(null);
  const [formData, setFormData] = useState({
    full_name: '',
    email: '',
    password: '',
    team_id: null,
    status: 'Active',
  });

  useEffect(() => {
    fetchMyBranch();
    fetchEmployees();
    fetchTeams();
  }, []);

  const fetchEmployees = async () => {
    try {
      const response = await fetch('http://localhost:8000/api/branch-manager/employees', {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to fetch employees');
      }

      const data = await response.json();
      setEmployees(data || []);
      setError(null);
    } catch (err) {
      setError(err.message || 'Failed to load employees');
      console.error('Error fetching employees:', err);
    } finally {
      setLoading(false);
    }
  };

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

      if (response.ok) {
        const data = await response.json();
        setTeams(data || []);
      }
    } catch (err) {
      console.error('Error fetching teams:', err);
    }
  };

  const handleOpenModal = (employee = null) => {
    if (employee) {
      setEditingEmployee(employee);
      setFormData({
        full_name: employee.full_name,
        email: employee.email,
        password: '',
        team_id: employee.team_id || null,
        status: employee.status,
      });
    } else {
      setEditingEmployee(null);
      setFormData({
        full_name: '',
        email: '',
        password: '',
        team_id: null,
        status: 'Active',
      });
    }
    setShowModal(true);
  };

  const handleCloseModal = () => {
    setShowModal(false);
    setEditingEmployee(null);
    setFormData({
      full_name: '',
      email: '',
      password: '',
      team_id: null,
      status: 'Active',
    });
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: name === 'team_id' ? (value ? parseInt(value) : null) : value
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      const url = editingEmployee
        ? `http://localhost:8000/api/branch-manager/employees/${editingEmployee.id}`
        : 'http://localhost:8000/api/branch-manager/employees';

      const method = editingEmployee ? 'PUT' : 'POST';

      // Prepare payload - omit password if empty in edit mode
      const payload = { ...formData };
      if (editingEmployee && !payload.password) {
        delete payload.password;
      }

      const response = await fetch(url, {
        method,
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || 'Failed to save employee');
      }

      await fetchEmployees();
      handleCloseModal();
    } catch (err) {
      setError(err.message || 'Failed to save employee');
    }
  };

  const handleStatusChange = async (employee) => {
    try {
      const newStatus = employee.status === 'Active' ? 'Inactive' : 'Active';
      const response = await fetch(`http://localhost:8000/api/branch-manager/employees/${employee.id}/status`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ status: newStatus }),
      });

      if (!response.ok) {
        throw new Error('Failed to update employee status');
      }

      await fetchEmployees();
    } catch (err) {
      setError(err.message || 'Failed to update employee status');
    }
  };

  const handleDeleteEmployee = async (employee) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete ${employee.full_name}?\n\n` +
      "They will no longer be able to log in. This action cannot be undone."
    );

    if (!confirmed) return;

    try {
      console.log(`🗑️ Deleting employee ID: ${employee.id}`);

      const response = await fetch(
        `http://localhost:8000/api/branch-manager/employees/${employee.id}`,
        {
          method: 'DELETE',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        }
      );

      console.log(`📊 Response Status: ${response.status}`);

      if (!response.ok) {
        const errorData = await response.json();
        console.error('❌ Error Response:', errorData);
        throw new Error(errorData.detail || `HTTP ${response.status}: Failed to delete employee`);
      }

      const result = await response.json();
      console.log('✅ Delete Success:', result);
      alert(`✓ ${result.message}`);

      // Refresh employee list
      setLoading(true);
      await fetchEmployees();
    } catch (err) {
      console.error('❌ Delete Error:', err);
      alert(`✗ Error: ${err.message}`);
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
        <div className="loading">Loading branch employees...</div>
      </motion.div>
    );
  }

  return (
    <motion.div
      className="management-container"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
    >
      <div className="management-header">
        <h1>👨‍💼 Branch Employees</h1>
        <p>Manage employees in your branch</p>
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
          ➕ Create Employee
        </button>
      </div>

      {employees.length === 0 ? (
        <div className="no-data">
          <p>No branch employees found</p>
        </div>
      ) : (
        <div className="table-wrapper">
          <table className="management-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Team</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {employees.map((emp) => (
                <tr key={emp.id}>
                  <td className="employee-name">{emp.full_name}</td>
                  <td className="employee-email">{emp.email}</td>
                  <td className="employee-role">{emp.role === 'Team Lead' ? '👑 Team Lead' : 'Employee'}</td>
                  <td className="employee-team">{emp.team_name || 'Unassigned'}</td>
                  <td>
                    <span className={`status status-${emp.status.toLowerCase()}`}>
                      {emp.status}
                    </span>
                  </td>
                  <td className="actions">
                    <button
                      type="button"
                      className="btn btn-sm btn-secondary"
                      onClick={() => handleOpenModal(emp)}
                      title="Edit employee"
                    >
                      ✏️ Edit
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm ${emp.status === 'Active' ? 'btn-warning' : 'btn-success'}`}
                      onClick={() => handleStatusChange(emp)}
                      title={emp.status === 'Active' ? 'Deactivate employee' : 'Activate employee'}
                    >
                      {emp.status === 'Active' ? '⏸️ Deactivate' : '▶️ Activate'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-danger"
                      onClick={() => handleDeleteEmployee(emp)}
                      title="Delete employee permanently"
                    >
                      🗑️ Delete
                    </button>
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
              <h2>{editingEmployee ? 'Edit Employee' : 'Create Employee'}</h2>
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
                <small>Your branch is automatically assigned to employees</small>
              </div>

              <div className="form-group">
                <label>Full Name *</label>
                <input
                  type="text"
                  name="full_name"
                  value={formData.full_name}
                  onChange={handleInputChange}
                  placeholder="Enter full name"
                  className="form-input"
                  required
                />
              </div>

              <div className="form-group">
                <label>Email *</label>
                <input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleInputChange}
                  placeholder="Enter email"
                  className="form-input"
                  disabled={!!editingEmployee}
                  required
                />
                {editingEmployee && <small>Email cannot be changed</small>}
              </div>

              {!editingEmployee && (
                <div className="form-group">
                  <label>Password *</label>
                  <input
                    type="password"
                    name="password"
                    value={formData.password}
                    onChange={handleInputChange}
                    placeholder="Enter password"
                    className="form-input"
                    required
                  />
                </div>
              )}

              {editingEmployee && (
                <div className="form-group">
                  <label>New Password (Leave empty to keep current)</label>
                  <input
                    type="password"
                    name="password"
                    value={formData.password}
                    onChange={handleInputChange}
                    placeholder="Enter new password or leave empty"
                    className="form-input"
                  />
                </div>
              )}

              <div className="form-group">
                <label>Team *</label>
                <select
                  name="team_id"
                  value={formData.team_id || ''}
                  onChange={handleInputChange}
                  className="form-input"
                  required
                >
                  <option value="">-- Select Team --</option>
                  {teams.map((team) => (
                    <option key={team.id} value={team.id}>
                      {team.name}
                    </option>
                  ))}
                </select>
                <small>Only teams from your branch are available</small>
              </div>

              <div className="form-group">
                <label>Status</label>
                <select
                  name="status"
                  value={formData.status}
                  onChange={handleInputChange}
                  className="form-input"
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>

              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={handleCloseModal}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  {editingEmployee ? 'Update' : 'Create'} Employee
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </motion.div>
  );
};

export default BranchEmployees;
