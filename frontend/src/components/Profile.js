import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { handleApiError, showSuccess } from '../utils/errorHandler';
import api from '../services/api';
import { formatDateTime } from '../utils/dateUtils';
import '../styles/profile.css';

const FALLBACK_DATE = 'N/A';

const Profile = () => {
  const { user, refreshUser } = useAuth();
  const [isEditing, setIsEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    full_name: user?.full_name || '',
    date_of_birth: user?.date_of_birth || '',
    password: '',
    confirm_password: '',
  });

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();

    // Validate passwords if user is trying to change password
    if (formData.password || formData.confirm_password) {
      if (formData.password !== formData.confirm_password) {
        handleApiError(new Error('Passwords do not match'));
        return;
      }
      if (!formData.password || !formData.password.trim()) {
        handleApiError(new Error('Password cannot be empty'));
        return;
      }
    }

    try {
      setLoading(true);
      const updatePayload = {
        full_name: formData.full_name,
        date_of_birth: formData.date_of_birth || null,
      };

      // Only include password if user provided one
      if (formData.password) {
        updatePayload.password = formData.password;
      }

      await api.patch('/auth/profile', updatePayload);
      showSuccess('Profile updated successfully!', 'Profile Updated');

      // Refresh user data to get updated_at timestamp
      await refreshUser();
      setIsEditing(false);

      // Reset password fields
      setFormData(prev => ({
        ...prev,
        password: '',
        confirm_password: ''
      }));
    } catch (err) {
      handleApiError(err, 'Failed to update profile');
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => {
    setFormData({
      full_name: user?.full_name || '',
      date_of_birth: user?.date_of_birth || '',
      password: '',
      confirm_password: '',
    });
    setIsEditing(false);
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'N/A';
    return formatDateTime(dateString);
  };

  const containerVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.5, ease: 'easeOut' }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, x: -20 },
    visible: {
      opacity: 1,
      x: 0,
      transition: { duration: 0.3, ease: 'easeOut' }
    }
  };

  return (
    <motion.div
      className="profile-container"
      variants={containerVariants}
      initial="hidden"
      animate="visible"
    >
      {/* Profile Header */}
      <motion.div className="profile-header" variants={itemVariants}>
        <div className="profile-avatar">
          {user?.full_name?.[0]?.toUpperCase() || 'U'}
        </div>
        <div className="profile-header-info">
          <h1 className="profile-name">{user?.full_name || 'User'}</h1>
          <p className="profile-role">{user?.role || 'Employee'}</p>
        </div>
        <motion.button
          className="btn btn-primary"
          onClick={() => setIsEditing(!isEditing)}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
        >
          {isEditing ? 'Cancel' : 'Edit Profile'}
        </motion.button>
      </motion.div>

      {/* Profile Content */}
      <motion.div className="profile-content" variants={itemVariants}>
        {/* Account Information */}
        <div className="profile-section">
          <h2 className="section-title">Account Information</h2>
          <div className="section-content">
            {!isEditing ? (
              // View Mode
              <div className="profile-grid">
                <div className="profile-field">
                  <label>Full Name</label>
                  <div className="field-value">{user?.full_name || 'N/A'}</div>
                </div>
                <div className="profile-field">
                  <label>Email</label>
                  <div className="field-value">{user?.email || 'N/A'}</div>
                </div>
                <div className="profile-field">
                  <label>Role</label>
                  <div className="field-value">
                    <span className={`role-badge role-${user?.role?.toLowerCase()}`}>
                      {user?.role || 'N/A'}
                    </span>
                  </div>
                </div>
                <div className="profile-field">
                  <label>Team</label>
                  <div className="field-value">{user?.team || 'Not Assigned'}</div>
                </div>
                <div className="profile-field">
                  <label>Date of Birth</label>
                  <div className="field-value">{user?.date_of_birth || '-'}</div>
                </div>
                <div className="profile-field">
                  <label>Account Status</label>
                  <div className="field-value">
                    <span className={`status-badge status-${user?.status?.toLowerCase().replace(/\s+/g, '-')}`}>
                      {user?.status || 'N/A'}
                    </span>
                  </div>
                </div>
                <div className="profile-field">
                  <label>Email Verification</label>
                  <div className="field-value">
                    <span className={`verification-badge ${user?.email_verified ? 'verified' : 'unverified'}`}>
                      {user?.email_verified ? '✓ Verified' : '✗ Unverified'}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              // Edit Mode
              <form onSubmit={handleSaveProfile} className="profile-form">
                <div className="form-group">
                  <label>Full Name *</label>
                  <input
                    type="text"
                    name="full_name"
                    value={formData.full_name}
                    onChange={handleInputChange}
                    placeholder="Your full name"
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Date of Birth</label>
                  <input
                    type="date"
                    name="date_of_birth"
                    value={formData.date_of_birth}
                    onChange={handleInputChange}
                    placeholder="YYYY-MM-DD"
                  />
                  <small>Optional - Your date of birth</small>
                </div>

                <div className="form-group">
                  <label>Email (Read-Only)</label>
                  <input
                    type="email"
                    value={user?.email || ''}
                    disabled
                    className="disabled-field"
                  />
                  <small>Email cannot be changed</small>
                </div>

                <div className="form-group">
                  <label>Role (Read-Only)</label>
                  <input
                    type="text"
                    value={user?.role || ''}
                    disabled
                    className="disabled-field"
                  />
                  <small>Role can only be changed by administrators</small>
                </div>

                <div className="form-divider">
                  <h3>Change Password (Optional)</h3>
                  <p>Leave blank if you do not want to change your password</p>
                </div>

                <div className="form-group">
                  <label>New Password</label>
                  <input
                    type="password"
                    name="password"
                    value={formData.password}
                    onChange={handleInputChange}
                    placeholder="Enter new password"
                  />
                </div>

                <div className="form-group">
                  <label>Confirm Password</label>
                  <input
                    type="password"
                    name="confirm_password"
                    value={formData.confirm_password}
                    onChange={handleInputChange}
                    placeholder="Confirm your password"
                  />
                </div>

                <div className="form-actions">
                  <motion.button
                    type="submit"
                    className="btn btn-primary"
                    disabled={loading}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                  >
                    {loading ? 'Saving...' : 'Save Changes'}
                  </motion.button>
                  <motion.button
                    type="button"
                    className="btn btn-secondary"
                    onClick={handleCancel}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                  >
                    Cancel
                  </motion.button>
                </div>
              </form>
            )}
          </div>
        </div>

        {/* Additional Information */}
        {!isEditing && (
          <div className="profile-section">
            <h2 className="section-title">Additional Information</h2>
            <div className="section-content">
              <div className="profile-grid">
                <div className="profile-field">
                  <label>Account Created</label>
                  <div className="field-value">{formatDate(user?.created_at)}</div>
                </div>
                <div className="profile-field">
                  <label>Last Updated</label>
                  <div className="field-value">{formatDate(user?.updated_at)}</div>
                </div>
              </div>
            </div>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
};

export default Profile;
