import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { dailyWorkService } from '../services/api';
import { formatDate, formatDateTime } from '../utils/dateUtils';

const DailyWork = () => {
  const [workTypes, setWorkTypes] = useState([]);
  const [todayWork, setTodayWork] = useState([]);
  const [workHistory, setWorkHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [successMessage, setSuccessMessage] = useState(null);

  // Form state
  const [formData, setFormData] = useState({
    work_type_id: '',
    platform: '',
    quantity: 0,
    remarks: '',
  });

  // Custom work type state (for when "Other" is selected)
  const [customWorkType, setCustomWorkType] = useState('');

  // History filters
  const [historyFilters, setHistoryFilters] = useState({
    start_date: '',
    end_date: '',
    work_type_id: '',
    status: '',
    platform: '',
  });

  const [submitting, setSubmitting] = useState(false);

  // Load initial data
  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);
        setError(null);

        // Load work types
        const typesRes = await dailyWorkService.getDailyWorkTypes();
        setWorkTypes(typesRes.data || []);

        // Load today's work
        const todayRes = await dailyWorkService.getMyTodayDailyWork();
        setTodayWork(todayRes.data?.entries || []);

        // Load work history
        const historyRes = await dailyWorkService.getMyDailyWorkHistory();
        setWorkHistory(historyRes.data?.entries || []);
      } catch (err) {
        console.error('Failed to load daily work data:', err);
        setError(`Failed to load data: ${err.response?.data?.detail || err.message}`);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, []);

  // Handle form input change
  const handleFormChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: name === 'quantity' ? parseInt(value) || 0 : value,
    }));

    // If work type changed from Other to something else, clear custom input
    if (name === 'work_type_id' && value) {
      const selectedType = workTypes.find((w) => w.id.toString() === value);
      if (selectedType && selectedType.name !== 'Other') {
        setCustomWorkType('');
      }
    }
  };

  // Handle custom work type input change
  const handleCustomWorkTypeChange = (e) => {
    setCustomWorkType(e.target.value);
  };

  // Handle form submit
  const handleFormSubmit = async (e) => {
    e.preventDefault();

    if (formData.quantity < 0) {
      setError('Quantity cannot be negative');
      return;
    }

    // Validate custom work type if "Other" is selected
    if (formData.work_type_id) {
      const selectedType = workTypes.find((w) => w.id.toString() === formData.work_type_id);
      if (selectedType && selectedType.name === 'Other') {
        if (!customWorkType.trim()) {
          setError('Please enter custom work type.');
          return;
        }
        if (customWorkType.trim().length < 2) {
          setError('Custom work type must be at least 2 characters.');
          return;
        }
        if (customWorkType.trim().length > 100) {
          setError('Custom work type cannot exceed 100 characters.');
          return;
        }
      }
    }

    try {
      setSubmitting(true);
      setError(null);

      const submitData = {
        work_type_id: formData.work_type_id ? parseInt(formData.work_type_id) : null,
        platform: formData.platform || null,
        quantity: formData.quantity,
        remarks: formData.remarks || null,
      };

      // Add custom work type if provided
      if (customWorkType.trim()) {
        submitData.custom_work_type_name = customWorkType.trim();
      }

      await dailyWorkService.addDailyWorkEntry(submitData);

      // Reload data
      const todayRes = await dailyWorkService.getMyTodayDailyWork();
      setTodayWork(todayRes.data?.entries || []);

      // Reset form
      setFormData({
        work_type_id: '',
        platform: '',
        quantity: 0,
        remarks: '',
      });
      setCustomWorkType('');
    } catch (err) {
      console.error('Failed to add daily work:', err);
      setError(`Failed to add work: ${err.response?.data?.detail || err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  // Handle status update
  const handleStatusUpdate = async (entryId, newStatus) => {
    try {
      setError(null);
      setSuccessMessage(null);
      console.log(`Updating status: ${newStatus}`);

      // Call API to update status
      const updateRes = await dailyWorkService.updateDailyWorkStatus(entryId, newStatus);
      console.log(`Status update response:`, updateRes);

      // Reload today's work data to refresh UI
      const todayRes = await dailyWorkService.getMyTodayDailyWork();
      console.log(`Today work response:`, todayRes);

      if (todayRes?.data?.entries && Array.isArray(todayRes.data.entries)) {
        setTodayWork(todayRes.data.entries);
      }

      // Reload history
      const historyRes = await dailyWorkService.getMyDailyWorkHistory();
      if (historyRes?.data?.entries && Array.isArray(historyRes.data.entries)) {
        setWorkHistory(historyRes.data.entries);
      }

      // Show success message
      setSuccessMessage(`Status updated to ${newStatus}`);
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (err) {
      console.error(`Status update failed:`, err.response?.data || err.message);
      setError(`Failed to update status: ${err.response?.data?.detail || err.message}`);
    }
  };

  // Handle history filter change
  const handleFilterChange = (e) => {
    const { name, value } = e.target;
    setHistoryFilters((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // Apply filters and reload history
  useEffect(() => {
    const loadHistory = async () => {
      try {
        setError(null);
        const params = {};
        if (historyFilters.start_date) params.start_date = historyFilters.start_date;
        if (historyFilters.end_date) params.end_date = historyFilters.end_date;
        if (historyFilters.work_type_id) params.work_type_id = historyFilters.work_type_id;
        if (historyFilters.status) params.status = historyFilters.status;
        if (historyFilters.platform) params.platform = historyFilters.platform;

        const historyRes = await dailyWorkService.getMyDailyWorkHistory(params);
        setWorkHistory(historyRes.data?.entries || []);
      } catch (err) {
        console.error('Failed to load work history:', err);
        setError(`Failed to load history: ${err.response?.data?.detail || err.message}`);
      }
    };

    const timer = setTimeout(loadHistory, 500);
    return () => clearTimeout(timer);
  }, [historyFilters]);

  // Calculate summary cards
  const calculateSummary = () => {
    return {
      total: todayWork.length,
      completed: todayWork.filter((w) => w.status === 'COMPLETED').length,
      pending: todayWork.filter((w) => w.status === 'PENDING').length,
      inProgress: todayWork.filter((w) => w.status === 'IN_PROGRESS').length,
      totalQuantity: todayWork.reduce((sum, w) => sum + (w.quantity || 0), 0),
    };
  };

  const summary = calculateSummary();

  // Format time display
  const formatTimeSpent = (seconds) => {
    if (!seconds) return '0m';
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    if (hours === 0) return `${minutes}m`;
    if (minutes === 0) return `${hours}h`;
    return `${hours}h ${minutes}m`;
  };

  // Get status badge color
  const getStatusBadgeClass = (status) => {
    const baseClass = 'status-badge';
    switch (status) {
      case 'PENDING':
        return `${baseClass} pending`;
      case 'IN_PROGRESS':
        return `${baseClass} in-progress`;
      case 'COMPLETED':
        return `${baseClass} completed`;
      case 'ON_HOLD':
        return `${baseClass} on-hold`;
      case 'CANCELLED':
        return `${baseClass} cancelled`;
      default:
        return baseClass;
    }
  };

  // Get valid status transitions
  const getValidTransitions = (currentStatus) => {
    const transitions = {
      PENDING: ['IN_PROGRESS', 'CANCELLED'],
      IN_PROGRESS: ['ON_HOLD', 'COMPLETED'],
      ON_HOLD: ['IN_PROGRESS'],
      COMPLETED: [],
      CANCELLED: [],
    };
    return transitions[currentStatus] || [];
  };

  if (loading) {
    return (
      <div className="daily-work-page">
        <div className="loading-spinner">Loading daily work...</div>
      </div>
    );
  }

  return (
    <motion.div
      className="daily-work-page"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
    >
      <div className="page-header">
        <h1>📝 Daily Work Management</h1>
        <p>Track your daily work activities and manage your to-do list</p>
      </div>

      {/* Error Message */}
      {error && (
        <motion.div
          className="error-message"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          {error}
          <button className="close-btn" onClick={() => setError(null)}>×</button>
        </motion.div>
      )}

      {/* Success Message */}
      {successMessage && (
        <motion.div
          className="success-message"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          ✓ {successMessage}
        </motion.div>
      )}

      {/* Today Summary Cards */}
      <motion.div
        className="daily-work-summary-grid"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ staggerChildren: 0.1, delayChildren: 0.2 }}
      >
        <motion.div className="summary-card total" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <div className="card-label">Today Entries</div>
          <div className="card-value">{summary.total}</div>
        </motion.div>
        <motion.div className="summary-card completed" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <div className="card-label">Completed</div>
          <div className="card-value">{summary.completed}</div>
        </motion.div>
        <motion.div className="summary-card pending" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <div className="card-label">Pending</div>
          <div className="card-value">{summary.pending}</div>
        </motion.div>
        <motion.div className="summary-card in-progress" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <div className="card-label">In Progress</div>
          <div className="card-value">{summary.inProgress}</div>
        </motion.div>
        <motion.div className="summary-card quantity" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <div className="card-label">Total Quantity</div>
          <div className="card-value">{summary.totalQuantity}</div>
        </motion.div>
      </motion.div>

      {/* Add Daily Work Form */}
      <motion.div
        className="daily-work-card add-form"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.3 }}
      >
        <h2>Add Daily Work Entry</h2>
        <form onSubmit={handleFormSubmit} className="daily-work-form">
          <div className="form-row">
            <div className="form-group">
              <label>Work Type</label>
              <select
                name="work_type_id"
                value={formData.work_type_id}
                onChange={handleFormChange}
                className="form-input select-input"
              >
                <option value="">Select a work type...</option>
                {workTypes && workTypes.length > 0 ? (
                  workTypes.map((type) => (
                    <option key={type.id} value={type.id}>
                      {type.name}
                    </option>
                  ))
                ) : (
                  <option disabled>No work types available</option>
                )}
              </select>
            </div>
          </div>

          {formData.work_type_id && workTypes.find((w) => w.id.toString() === formData.work_type_id)?.name === 'Other' && (
            <div className="form-row">
              <div className="form-group">
                <label>Custom Work Type *</label>
                <input
                  type="text"
                  value={customWorkType}
                  onChange={handleCustomWorkTypeChange}
                  placeholder="Enter custom work type..."
                  className="form-input"
                  maxLength="100"
                />
              </div>
            </div>
          )}

          <div className="form-row">
            <div className="form-group">
              <label>Platform</label>
              <select
                name="platform"
                value={formData.platform}
                onChange={handleFormChange}
                className="form-input select-input"
              >
                <option value="">Select Platform</option>
                <option value="Amazon">Amazon</option>
                <option value="Ebay">Ebay</option>
                <option value="LCWH">LCWH</option>
                <option value="Shopify">Shopify</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label>Quantity</label>
              <input
                type="number"
                name="quantity"
                value={formData.quantity}
                onChange={handleFormChange}
                min="0"
                className="form-input"
              />
            </div>
          </div>

          <div className="form-group full-width">
            <label>Remarks</label>
            <textarea
              name="remarks"
              value={formData.remarks}
              onChange={handleFormChange}
              placeholder="Add any remarks or notes..."
              className="form-input textarea-input"
              rows="3"
            />
          </div>

          <button type="submit" className="submit-btn" disabled={submitting}>
            {submitting ? 'Adding...' : 'Add Work Entry'}
          </button>
        </form>
      </motion.div>

      {/* Today's Work Table */}
      <motion.div
        className="daily-work-card today-work"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.4 }}
      >
        <h2>My Today Work</h2>
        {todayWork.length > 0 ? (
          <div className="daily-work-table-wrapper">
            <table className="daily-work-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Work Type</th>
                  <th>Title</th>
                  <th>Platform</th>
                  <th>Reference</th>
                  <th>Qty</th>
                  <th>Status</th>
                  <th>Remarks</th>
                  <th>Time</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {todayWork.map((work) => (
                  <tr key={work.id}>
                    <td>{formatDate(work.work_date)}</td>
                    <td>{work.work_type_name || 'N/A'}</td>
                    <td className="work-title">{work.work_title}</td>
                    <td>{work.platform || 'N/A'}</td>
                    <td>{work.reference_no || 'N/A'}</td>
                    <td>{work.quantity || 0}</td>
                    <td>
                      <span className={getStatusBadgeClass(work.status)}>
                        {work.status}
                      </span>
                    </td>
                    <td className="remarks-cell">{work.remarks || '-'}</td>
                    <td>{formatTimeSpent(work.time_spent_seconds)}</td>
                    <td className="actions-cell">
                      <div className="status-actions">
                        {getValidTransitions(work.status).map((nextStatus) => (
                          <button
                            key={nextStatus}
                            className="action-btn"
                            onClick={() => {
                              console.log(`Complete button clicked: ${work.id}`);
                              console.log(`Sending status: ${nextStatus}`);
                              handleStatusUpdate(work.id, nextStatus);
                            }}
                            title={`Change to ${nextStatus}`}
                          >
                            {nextStatus === 'IN_PROGRESS' && '▶'}
                            {nextStatus === 'COMPLETED' && '✓'}
                            {nextStatus === 'ON_HOLD' && '⏸'}
                            {nextStatus === 'CANCELLED' && '✕'}
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="empty-state">No work entries for today. Add your first one!</p>
        )}
      </motion.div>

      {/* Work History */}
      <motion.div
        className="daily-work-card history-section"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.5 }}
      >
        <h2>My Work History</h2>

        {/* Filters */}
        <div className="history-filters">
          <input
            type="date"
            name="start_date"
            value={historyFilters.start_date}
            onChange={handleFilterChange}
            className="filter-input"
            placeholder="Start Date"
          />
          <input
            type="date"
            name="end_date"
            value={historyFilters.end_date}
            onChange={handleFilterChange}
            className="filter-input"
            placeholder="End Date"
          />
          <select
            name="work_type_id"
            value={historyFilters.work_type_id}
            onChange={handleFilterChange}
            className="filter-input"
          >
            <option value="">All Work Types</option>
            {workTypes && workTypes.map((type) => (
              <option key={type.id} value={type.id}>
                {type.name}
              </option>
            ))}
          </select>
          <select
            name="status"
            value={historyFilters.status}
            onChange={handleFilterChange}
            className="filter-input"
          >
            <option value="">All Status</option>
            <option value="PENDING">PENDING</option>
            <option value="IN_PROGRESS">IN_PROGRESS</option>
            <option value="COMPLETED">COMPLETED</option>
            <option value="ON_HOLD">ON_HOLD</option>
            <option value="CANCELLED">CANCELLED</option>
          </select>
          <input
            type="text"
            name="platform"
            value={historyFilters.platform}
            onChange={handleFilterChange}
            className="filter-input"
            placeholder="Platform..."
          />
        </div>

        {/* History Table */}
        {workHistory.length > 0 ? (
          <div className="daily-work-table-wrapper">
            <table className="daily-work-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Work Type</th>
                  <th>Title</th>
                  <th>Platform</th>
                  <th>Reference</th>
                  <th>Qty</th>
                  <th>Status</th>
                  <th>Remarks</th>
                  <th>Time</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {workHistory.map((work) => (
                  <tr key={work.id}>
                    <td>{formatDate(work.work_date)}</td>
                    <td>{work.work_type_name || 'N/A'}</td>
                    <td className="work-title">{work.work_title}</td>
                    <td>{work.platform || 'N/A'}</td>
                    <td>{work.reference_no || 'N/A'}</td>
                    <td>{work.quantity || 0}</td>
                    <td>
                      <span className={getStatusBadgeClass(work.status)}>
                        {work.status}
                      </span>
                    </td>
                    <td className="remarks-cell">{work.remarks || '-'}</td>
                    <td>{formatTimeSpent(work.time_spent_seconds)}</td>
                    <td>{formatDateTime(work.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="empty-state">No work history matching the filters.</p>
        )}
      </motion.div>
    </motion.div>
  );
};

export default DailyWork;
