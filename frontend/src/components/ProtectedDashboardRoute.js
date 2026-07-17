import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { hasAdminAccess, normalizeRole, getDashboardPath } from '../utils/roleHelper';

export const ProtectedDashboardRoute = ({ children, requiredRole }) => {
  const { user, isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="loading-container">
        <div className="loading">Loading...</div>
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }

  const normalizedUserRole = normalizeRole(user?.role);
  const normalizedRequiredRole = normalizeRole(requiredRole);

  if (normalizedRequiredRole === 'ADMIN' && hasAdminAccess(user)) {
    return children;
  }

  if (normalizedUserRole !== normalizedRequiredRole) {
    return <Navigate to={getDashboardPath(user)} replace />;
  }

  return children;
};
