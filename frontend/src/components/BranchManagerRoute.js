import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { normalizeRole } from '../utils/roleHelper';
import { motion } from 'framer-motion';

const BranchManagerRoute = ({ children }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="loading-container">
        <div className="loading">Loading...</div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const normalizedRole = normalizeRole(user.role);
  const isBranchManager = normalizedRole === 'BRANCH_MANAGER';

  if (!isBranchManager) {
    return (
      <motion.div
        className="access-denied-container"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <div className="access-denied-card">
          <h1 className="access-denied-title">Access Denied</h1>
          <p className="access-denied-message">
            This page is only available for Branch Managers.
          </p>
          <p className="access-denied-role">
            Your role: <strong>{user.role}</strong>
          </p>
          <a href="/dashboard" className="btn btn-primary">
            Go to Dashboard
          </a>
        </div>
      </motion.div>
    );
  }

  return children;
};

export default BranchManagerRoute;
