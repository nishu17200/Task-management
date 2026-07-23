import React, { createContext, useState, useContext, useEffect } from 'react';
import api from '../services/api';
import { getApiOrigin } from '../config/api';
import { hasAdminAccess, normalizeRole } from '../utils/roleHelper';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Check if user is logged in on mount
  useEffect(() => {
    const token = localStorage.getItem('access_token');
    if (token) {
      verifyToken(token);
    } else {
      setLoading(false);
    }
  }, []);

  const verifyToken = async (token) => {
    try {
      api.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      const response = await api.get('/auth/me');
      setUser(response.data);
      setError(null);
    } catch (err) {
      console.error("Verify token error:", {
        status: err.response?.status,
        url: `${api.defaults.baseURL}/auth/me`,
        message: err.message
      });
      localStorage.removeItem('access_token');
      delete api.defaults.headers.common['Authorization'];
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  const register = async (fullName, email, password, confirmPassword, branchId, teamId, dateOfBirth = null) => {
    const API_URL = getApiOrigin();
    const registerUrl = `${API_URL}/api/auth/register`;

    try {
      setError(null);
      console.log("Register URL:", registerUrl);

      const payload = {
        full_name: fullName,
        email,
        password,
        confirm_password: confirmPassword,
        branch_id: branchId,
        team_id: teamId,
        date_of_birth: dateOfBirth || null,
      };
      console.log("Register Payload:", payload);

      const response = await api.post('/auth/register', payload);

      const { access_token, user: userData } = response.data;
      localStorage.setItem('access_token', access_token);
      api.defaults.headers.common['Authorization'] = `Bearer ${access_token}`;

      // Pull the canonical user after login so role/team changes made by
      // a manager are reflected before dashboard routing happens.
      let canonicalUser = userData;
      try {
        const meResponse = await api.get('/auth/me', { skipAuthRedirect: true });
        canonicalUser = meResponse.data || userData;
      } catch (verifyErr) {
        console.warn('Post-login user refresh failed, using login payload:', verifyErr.message);
      }

      setUser(canonicalUser);

      return {
        ...response.data,
        user: canonicalUser,
      };
    } catch (err) {
      let errorMsg = 'Registration failed';

      if (err.response?.data?.detail) {
        errorMsg = err.response.data.detail;
      } else if (err.response?.data) {
        errorMsg = JSON.stringify(err.response.data);
      } else if (err.response?.status) {
        errorMsg = `Server error (${err.response.status}): ${err.response.statusText}`;
      } else if (err.message) {
        errorMsg = err.message;
      }

      console.error("Register error:", {
        status: err.response?.status,
        statusText: err.response?.statusText,
        url: registerUrl,
        detail: err.response?.data?.detail,
        fullData: err.response?.data,
        message: err.message,
        fullError: err
      });

      setError(errorMsg);
      throw new Error(errorMsg);
    }
  };

  const login = async (email, password) => {
    const API_URL = getApiOrigin();
    const loginUrl = `${API_URL}/api/auth/login`;

    try {
      setError(null);
      console.log("Login URL:", loginUrl);
      const response = await api.post(
        '/auth/login',
        {
          email,
          password,
        },
        { skipAuthRedirect: true }
      );

      const { access_token, user: userData } = response.data;
      localStorage.setItem('access_token', access_token);
      api.defaults.headers.common['Authorization'] = `Bearer ${access_token}`;
      setUser(userData);

      return response.data;
    } catch (err) {
      let errorMsg = 'Login failed';

      if (err.response?.data?.detail) {
        errorMsg = err.response.data.detail;
      } else if (err.response?.data) {
        errorMsg = JSON.stringify(err.response.data);
      } else if (err.response?.status) {
        errorMsg = `Server error (${err.response.status}): ${err.response.statusText}`;
      } else if (err.message) {
        errorMsg = err.message;
      }

      console.error("Login error:", {
        status: err.response?.status,
        statusText: err.response?.statusText,
        url: loginUrl,
        detail: err.response?.data?.detail,
        fullData: err.response?.data,
        message: err.message,
        fullError: err
      });

      setError(errorMsg);
      throw new Error(errorMsg);
    }
  };

  const verifyEmail = async (token, email) => {
    try {
      setError(null);
      const verifyUrl = `${api.defaults.baseURL}/auth/verify-email`;
      console.log("Verify email URL:", verifyUrl);
      const response = await api.get('/auth/verify-email', {
        params: { token, email },
      });
      return response.data;
    } catch (err) {
      const errorMsg = err.response?.data?.detail || err.message || 'Email verification failed';
      console.error("Verify email error:", {
        status: err.response?.status,
        url: `${api.defaults.baseURL}/auth/verify-email`,
        message: errorMsg
      });
      setError(errorMsg);
      throw new Error(errorMsg);
    }
  };

  const resendVerificationEmail = async (email) => {
    try {
      setError(null);
      const resendUrl = `${api.defaults.baseURL}/auth/resend-verification`;
      console.log("Resend verification URL:", resendUrl);
      const response = await api.post('/auth/resend-verification', {
        email,
      });
      return response.data;
    } catch (err) {
      const errorMsg = err.response?.data?.detail || err.message || 'Failed to resend verification email';
      console.error("Resend verification error:", {
        status: err.response?.status,
        url: `${api.defaults.baseURL}/auth/resend-verification`,
        message: errorMsg
      });
      setError(errorMsg);
      throw new Error(errorMsg);
    }
  };

  const refreshUser = async () => {
    try {
      const response = await api.get('/auth/me');
      setUser(response.data);
      setError(null);
      return response.data;
    } catch (err) {
      console.error("Refresh user error:", err.message);
      setError('Failed to refresh user data');
      throw err;
    }
  };

  const logout = () => {
    localStorage.removeItem('access_token');
    delete api.defaults.headers.common['Authorization'];
    setUser(null);
    setError(null);
  };

  const isAuthenticated = !!user;
  const normalizedRole = normalizeRole(user?.role);
  const isAdmin = hasAdminAccess(user);
  const isManager = normalizedRole === 'BRANCH_MANAGER';
  const isBranchManager = normalizedRole === 'BRANCH_MANAGER';
  const isTeamLead = normalizedRole === 'TEAM_LEAD';
  const isEmployee = normalizedRole === 'EMPLOYEE';

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        error,
        token: localStorage.getItem('access_token'),
        register,
        login,
        logout,
        verifyEmail,
        resendVerificationEmail,
        refreshUser,
        isAuthenticated,
        isAdmin,
        isManager,
        isBranchManager,
        isTeamLead,
        isEmployee,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
