import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { handleApiError, showSuccess } from '../utils/errorHandler';
import { formatDate } from '../utils/dateUtils';
import api from '../services/api';
import '../styles/approvals.css';

const Approvals = () => {
  // State
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Filters
  const [filters, setFilters] = useState({
    status: 'PENDING',
    request_type: '',
    employee_name: '',
    team: '',
    start_date: '',
    end_date: '',
  });

  // Modal states
  const [approveModal, setApproveModal] = useState({
    open: false,
    requestId: null,
    requestType: null,
    remark: '',
  });

  const [rejectModal, setRejectModal] = useState({
    open: false,
    requestId: null,
    remark: '',
  });

  // Fetch requests on mount and filter change
  useEffect(() => {
    fetchRequests();
  }, [filters]);

  const fetchRequests = async () => {
    try {
      setLoading(true);
      setError(null);

      const params = {};
      if (filters.status && filters.status !== 'ALL') params.status = filters.status;
      if (filters.request_type) params.request_type = filters.request_type;
      if (filters.employee_name) params.employee_name = filters.employee_name;
      if (filters.team) params.team = filters.team;
      if (filters.start_date) params.start_date = filters.start_date;
      if (filters.end_date) params.end_date = filters.end_date;

      const response = await api.get('/attendance/requests/manage', { params });
      setRequests(response.data.requests || []);
    } catch (err) {
      const errorMsg = err.response?.data?.detail || err.message || 'Failed to load requests';
      setError(errorMsg);
      handleApiError(err, 'Failed to load attendance requests');
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async () => {
    if (!approveModal.requestId) return;

    try {
      setLoading(true);
      await api.post(`/attendance/requests/${approveModal.requestId}/approve`, {
        admin_remark: approveModal.remark || null,
      });

      showSuccess('Request approved successfully', 'Approved');
      setApproveModal({ open: false, requestId: null, requestType: null, remark: '' });
      fetchRequests();
    } catch (err) {
      const errorMsg = err.response?.data?.detail || err.message || 'Failed to approve request';
      handleApiError(err, errorMsg);
    } finally {
      setLoading(false);
    }
  };

  const handleReject = async () => {
    if (!rejectModal.requestId) return;

    try {
      setLoading(true);
      await api.post(`/attendance/requests/${rejectModal.requestId}/reject`, {
        admin_remark: rejectModal.remark || null,
      });

      showSuccess('Request rejected', 'Rejected');
      setRejectModal({ open: false, requestId: null, remark: '' });
      fetchRequests();
    } catch (err) {
      const errorMsg = err.response?.data?.detail || err.message || 'Failed to reject request';
      handleApiError(err, errorMsg);
    } finally {
      setLoading(false);
    }
  };

  const handleFilterChange = (field, value) => {
    setFilters(prev => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleResetFilters = () => {
    setFilters({
      status: 'PENDING',
      request_type: '',
      employee_name: '',
      team: '',
      start_date: '',
      end_date: '',
    });
  };

  return (
    <motion.div
      className="approvals-container"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
    >
      {/* Header */}
      <div className="page-header">
        <h1 className="page-title">✅ Approvals</h1>
        <p className="page-subtitle">Manage attendance requests</p>
      </div>

      {/* Filters */}
      <motion.div
        className="filters-card"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
      >
        <h3>Filters</h3>
        <div className="filters-grid">
          <div className="filter-item">
            <label>Status</label>
            <select
              value={filters.status}
              onChange={(e) => handleFilterChange('status', e.target.value)}
            >
              <option value="ALL">All</option>
              <option value="PENDING">Pending</option>
              <option value="APPROVED">Approved</option>
              <option value="REJECTED">Rejected</option>
            </select>
          </div>

          <div className="filter-item">
            <label>Request Type</label>
            <select
              value={filters.request_type}
              onChange={(e) => handleFilterChange('request_type', e.target.value)}
            >
              <option value="">All Types</option>
              <option value="WFH">WFH</option>
              <option value="HALF_DAY">Half Day</option>
              <option value="LEAVE">Leave</option>
              <option value="OTHER">Other</option>
            </select>
          </div>

          <div className="filter-item">
            <label>Employee Name</label>
            <input
              type="text"
              placeholder="Search employee..."
              value={filters.employee_name}
              onChange={(e) => handleFilterChange('employee_name', e.target.value)}
            />
          </div>

          <div className="filter-item">
            <label>Team</label>
            <input
              type="text"
              placeholder="Filter by team..."
              value={filters.team}
              onChange={(e) => handleFilterChange('team', e.target.value)}
            />
          </div>

          <div className="filter-item">
            <label>From Date</label>
            <input
              type="date"
              value={filters.start_date}
              onChange={(e) => handleFilterChange('start_date', e.target.value)}
            />
          </div>

          <div className="filter-item">
            <label>To Date</label>
            <input
              type="date"
              value={filters.end_date}
              onChange={(e) => handleFilterChange('end_date', e.target.value)}
            />
          </div>
        </div>

        <div className="filter-actions">
          <button className="btn btn-secondary" onClick={handleResetFilters}>
            Reset Filters
          </button>
        </div>
      </motion.div>

      {/* Error Message */}
      {error && (
        <motion.div
          className="error-banner"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
        >
          {error}
        </motion.div>
      )}

      {/* Requests Table */}
      <motion.div
        className="requests-card"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
      >
        <h3>Requests</h3>

        {loading && !requests.length ? (
          <div className="loading">
            <div className="spinner"></div>
            <p>Loading requests...</p>
          </div>
        ) : requests.length === 0 ? (
          <div className="empty-state">
            <p>No requests found</p>
          </div>
        ) : (
          <div className="table-wrapper">
            <table className="requests-table">
              <thead>
                <tr>
                  <th>Employee Name</th>
                  <th>Email</th>
                  <th>Team</th>
                  <th>Request Type</th>
                  <th>Request Date</th>
                  <th>Reason</th>
                  <th>Other Request</th>
                  <th>Status</th>
                  <th>Requested At</th>
                  <th>Reviewed At</th>
                  <th>Admin Remark</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((request) => (
                  <tr key={request.id}>
                    <td>{request.employee_name || 'N/A'}</td>
                    <td>{request.employee_email || 'N/A'}</td>
                    <td>{request.employee_team || 'N/A'}</td>
                    <td>
                      <span className="badge badge-type">{request.request_type}</span>
                    </td>
                    <td>{formatDate(request.request_date)}</td>
                    <td className="reason-cell">{request.reason}</td>
                    <td className="other-cell">{request.other_request_text || 'N/A'}</td>
                    <td>
                      <span className={`badge badge-${request.status.toLowerCase()}`}>
                        {request.status}
                      </span>
                    </td>
                    <td>{formatDate(request.created_at)}</td>
                    <td>{request.reviewed_at ? formatDate(request.reviewed_at) : 'N/A'}</td>
                    <td className="remark-cell">{request.admin_remark || 'N/A'}</td>
                    <td className="actions-cell">
                      {request.status === 'PENDING' ? (
                        <div className="action-buttons">
                          <button
                            className="btn-approve"
                            onClick={() =>
                              setApproveModal({
                                open: true,
                                requestId: request.id,
                                requestType: request.request_type,
                                remark: '',
                              })
                            }
                            disabled={loading}
                            title="Approve request"
                          >
                            ✓ Approve
                          </button>
                          <button
                            className="btn-reject"
                            onClick={() =>
                              setRejectModal({
                                open: true,
                                requestId: request.id,
                                remark: '',
                              })
                            }
                            disabled={loading}
                            title="Reject request"
                          >
                            ✕ Reject
                          </button>
                        </div>
                      ) : (
                        <span className="status-badge">{request.status}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </motion.div>

      {/* Approve Modal */}
      {approveModal.open && (
        <div className="modal-overlay" onClick={() => setApproveModal({ ...approveModal, open: false })}>
          <motion.div
            className="modal-content"
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
          >
            <h3>Approve Request</h3>
            <p className="request-info">
              Request Type: <strong>{approveModal.requestType}</strong>
            </p>
            <div className="form-group">
              <label>Admin Remark (optional)</label>
              <textarea
                value={approveModal.remark}
                onChange={(e) =>
                  setApproveModal({ ...approveModal, remark: e.target.value })
                }
                placeholder="Add a remark..."
                rows="3"
              />
            </div>
            <div className="modal-actions">
              <button
                className="btn btn-primary"
                onClick={handleApprove}
                disabled={loading}
              >
                Approve
              </button>
              <button
                className="btn btn-secondary"
                onClick={() => setApproveModal({ ...approveModal, open: false })}
                disabled={loading}
              >
                Cancel
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Reject Modal */}
      {rejectModal.open && (
        <div className="modal-overlay" onClick={() => setRejectModal({ ...rejectModal, open: false })}>
          <motion.div
            className="modal-content"
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
          >
            <h3>Reject Request</h3>
            <div className="form-group">
              <label>Admin Remark</label>
              <textarea
                value={rejectModal.remark}
                onChange={(e) =>
                  setRejectModal({ ...rejectModal, remark: e.target.value })
                }
                placeholder="Reason for rejection..."
                rows="3"
              />
            </div>
            <div className="modal-actions">
              <button
                className="btn btn-danger"
                onClick={handleReject}
                disabled={loading}
              >
                Reject
              </button>
              <button
                className="btn btn-secondary"
                onClick={() => setRejectModal({ ...rejectModal, open: false })}
                disabled={loading}
              >
                Cancel
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </motion.div>
  );
};

export default Approvals;
