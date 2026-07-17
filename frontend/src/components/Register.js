import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import SelectDropdown from './SelectDropdown';
import '../styles/auth-complete-theme.css';

const Register = () => {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [branchId, setBranchId] = useState('');
  const [teamId, setTeamId] = useState('');
  const [branches, setBranches] = useState([]);
  const [teams, setTeams] = useState([]);
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingBranches, setLoadingBranches] = useState(true);
  const [loadingTeams, setLoadingTeams] = useState(false);
  const { register } = useAuth();
  const navigate = useNavigate();

  // Fetch branches on mount
  useEffect(() => {
    fetchBranches();
  }, []);

  // Fetch teams when branch is selected
  useEffect(() => {
    if (branchId) {
      fetchTeams(branchId);
      setTeamId(''); // Reset team selection when branch changes
    } else {
      setTeams([]);
      setTeamId('');
    }
  }, [branchId]);

  const fetchBranches = async () => {
    try {
      setLoadingBranches(true);
      const response = await fetch('http://localhost:8000/api/branches/active');
      if (!response.ok) {
        throw new Error('Failed to fetch branches');
      }
      const data = await response.json();
      setBranches(data || []);
      setError('');
    } catch (err) {
      setError('Failed to load branches');
      console.error('Error fetching branches:', err);
      setBranches([]);
    } finally {
      setLoadingBranches(false);
    }
  };

  const fetchTeams = async (selectedBranchId) => {
    try {
      setLoadingTeams(true);
      const response = await fetch(`http://localhost:8000/api/teams/active?branch_id=${selectedBranchId}`);
      if (!response.ok) {
        throw new Error('Failed to fetch teams');
      }
      const data = await response.json();
      setTeams(data || []);
    } catch (err) {
      console.error('Error fetching teams:', err);
      setTeams([]);
    } finally {
      setLoadingTeams(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    // Validate branch is selected
    if (!branchId) {
      setError('Please select a branch');
      return;
    }

    // Validate team is selected
    if (!teamId) {
      setError('Please select a team');
      return;
    }

    // Validate password is not empty
    if (!password || !password.trim()) {
      setError('Password cannot be empty');
      return;
    }

    // Validate passwords match
    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setLoading(true);

    try {
      // Call register with branch_id and team_id instead of team string
      await register(
        fullName,
        email,
        password,
        confirmPassword,
        parseInt(branchId),
        parseInt(teamId),
        dateOfBirth
      );
      navigate(`/verify-email?email=${email}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <motion.div
        className="auth-card"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <img src="/nova-logo-official.svg" alt="NOVA Task Management System" className="auth-logo" />
        <div>
          <h1 className="auth-title">Create Account</h1>
          <p className="auth-subtitle">Register as Employee</p>

          {error && (
            <motion.div
              className="auth-error"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              role="alert"
            >
              ⚠️ {error}
            </motion.div>
          )}

          <form onSubmit={handleSubmit} className="auth-form register-form">
            <div className="form-group">
              <label htmlFor="fullName">Full Name</label>
              <input
                type="text"
                id="fullName"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                disabled={loading}
                placeholder="John Doe"
                autoComplete="name"
              />
            </div>

            <div className="form-group">
              <label htmlFor="email">Email</label>
              <input
                type="email"
                id="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={loading}
                placeholder="john@example.com"
                autoComplete="email"
              />
            </div>

            <div className="form-group">
              <label htmlFor="password">Password</label>
              <input
                type="password"
                id="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                disabled={loading}
                placeholder="Enter any password"
                autoComplete="new-password"
              />
            </div>

            <div className="form-group">
              <label htmlFor="confirmPassword">Confirm Password</label>
              <input
                type="password"
                id="confirmPassword"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                disabled={loading}
                placeholder="Confirm your password"
                autoComplete="new-password"
              />
            </div>

            <div className="form-group">
              <label htmlFor="branch">Branch <span style={{ color: '#ff1654' }}>*</span></label>
              {loadingBranches ? (
                <div style={{ padding: '10px', color: '#888' }}>Loading branches...</div>
              ) : (
                <select
                  id="branch"
                  value={branchId}
                  onChange={(e) => setBranchId(e.target.value)}
                  disabled={loading || branches.length === 0}
                >
                  <option value="">Select branch</option>
                  {branches.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="team">Team <span style={{ color: '#ff1654' }}>*</span></label>
              {!branchId ? (
                <div style={{
                  padding: '10px 12px',
                  borderRadius: '6px',
                  border: '1px solid #444',
                  backgroundColor: '#1a1a2e',
                  color: '#888',
                  fontSize: '14px',
                }}>
                  Select branch first
                </div>
              ) : loadingTeams ? (
                <div style={{ padding: '10px', color: '#888' }}>Loading teams...</div>
              ) : (
                <select
                  id="team"
                  value={teamId}
                  onChange={(e) => setTeamId(e.target.value)}
                  disabled={loading || !branchId || teams.length === 0}
                >
                  <option value="">Select team</option>
                  {teams.length > 0 ? (
                    teams.map((team) => (
                      <option key={team.id} value={team.id}>
                        {team.name}
                      </option>
                    ))
                  ) : (
                    <option disabled>No teams found</option>
                  )}
                </select>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="dateOfBirth">Date of Birth</label>
              <input
                type="date"
                id="dateOfBirth"
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                disabled={loading}
                placeholder="YYYY-MM-DD"
              />
              <small>Optional - Your date of birth</small>
            </div>

            <motion.button
              type="submit"
              className="auth-button"
              disabled={loading}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              {loading ? 'Registering...' : 'Register'}
            </motion.button>
          </form>

          <p className="auth-link">
            Already have an account?{' '}
            <Link to="/login">Sign in here</Link>
          </p>
        </div>

        <div className="auth-note">
          ℹ️ Only Employee registration available. Admins and Managers are created by administrators.
        </div>
      </motion.div>
    </div>
  );
};

export default Register;
