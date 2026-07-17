import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { handleApiError, showSuccess } from '../utils/errorHandler';
import api from '../services/api';
import { formatTime, formatDuration } from '../utils/dateUtils';
import '../styles/attendance-management.css';

const AttendanceManagement = () => {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [dateRangeError, setDateRangeError] = useState(null);

  // Employee suggestions
  const [employeeSuggestions, setEmployeeSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [branchOptions, setBranchOptions] = useState([]);
  const [teamOptions, setTeamOptions] = useState([]);
  const [markEmployeeSuggestions, setMarkEmployeeSuggestions] = useState([]);
  const [showMarkEmployeeSuggestions, setShowMarkEmployeeSuggestions] = useState(false);

  // Filters
  const [filters, setFilters] = useState({
    quick_filter: 'Today', // Today, Custom
    start_date: '',
    end_date: '',
    employee_name: '',
    employee_id: '',
    branch_id: '',
    team_id: '',
    team: '',
    record_status: 'All',
    work_mode: 'All',
  });

  // Modal states
  const [rejectModal, setRejectModal] = useState({
    open: false,
    recordId: null,
    remark: '',
  });

  const [markModal, setMarkModal] = useState({
    type: null,
    open: false,
    branch_id: '',
    team_id: '',
    user_id: '',
    employee_name: '',
    date: '',
    remark: '',
  });

  // Summary stats
  const [stats, setStats] = useState({
    total: 0,
    present: 0,
    wfh_pending: 0,
    absent: 0,
    on_leave: 0,
  });

  // Get today's date (IST - Asia/Kolkata)
  const getTodayDate = () => {
    const now = new Date();
    const istFormatter = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const parts = istFormatter.formatToParts(now);
    const year = parts.find(p => p.type === 'year').value;
    const month = parts.find(p => p.type === 'month').value;
    const day = parts.find(p => p.type === 'day').value;
    return `${year}-${month}-${day}`;
  };

  // Format date string (YYYY-MM-DD) to readable format (DD MMM YYYY)
  const formatDateDisplay = (dateString) => {
    if (!dateString) return 'N/A';
    const [year, month, day] = dateString.split('-');
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthIndex = parseInt(month) - 1;
    return `${day} ${monthNames[monthIndex]} ${year}`;
  };

  const getTeamsForBranch = (branchId) => {
    if (!branchId) return teamOptions;
    return teamOptions.filter(team => String(team.branch_id) === String(branchId));
  };

  const getEmptyMarkModal = (type = null, open = false) => ({
    type,
    open,
    branch_id: '',
    team_id: '',
    user_id: '',
    employee_name: '',
    date: open ? getTodayDate() : '',
    remark: '',
  });

  const fetchFilterOptions = async () => {
    try {
      const [branchesResponse, teamsResponse] = await Promise.all([
        api.get('/branches/active'),
        api.get('/teams/active'),
      ]);
      setBranchOptions(branchesResponse.data || []);
      setTeamOptions(teamsResponse.data || []);
    } catch (err) {
      console.error('Failed to fetch attendance filter options:', err);
    }
  };

  // Fetch employee suggestions
  const fetchEmployeeSuggestions = async (query, sourceFilters = filters) => {
    if (!query || query.length < 1) {
      setEmployeeSuggestions([]);
      return;
    }

    try {
      const response = await api.get('/attendance/employee-suggestions', {
        params: {
          query,
          branch_id: sourceFilters.branch_id || undefined,
          team_id: sourceFilters.team_id || undefined,
        }
      });
      setEmployeeSuggestions(response.data || []);
    } catch (err) {
      console.error('Failed to fetch suggestions:', err);
      setEmployeeSuggestions([]);
    }
  };

  // Handle employee name search
  const handleEmployeeNameChange = (value) => {
    setFilters(prev => ({
      ...prev,
      employee_name: value,
      employee_id: '',
    }));

    if (value.length > 0) {
      fetchEmployeeSuggestions(value);
      setShowSuggestions(true);
    } else {
      setShowSuggestions(false);
      setEmployeeSuggestions([]);
    }
  };

  // Select employee from suggestions
  const selectEmployee = (employee) => {
    setFilters(prev => ({
      ...prev,
      employee_name: employee.full_name,
      employee_id: employee.id.toString(),
    }));
    setShowSuggestions(false);
  };

  const fetchMarkEmployeeSuggestions = async (query = '', sourceModal = markModal) => {
    const trimmedQuery = (query || '').trim();
    if (!trimmedQuery && !sourceModal.branch_id && !sourceModal.team_id) {
      setMarkEmployeeSuggestions([]);
      return;
    }

    try {
      const response = await api.get('/attendance/employee-suggestions', {
        params: {
          query: trimmedQuery,
          branch_id: sourceModal.branch_id || undefined,
          team_id: sourceModal.team_id || undefined,
          limit: 50,
        },
      });
      setMarkEmployeeSuggestions(response.data || []);
    } catch (err) {
      console.error('Failed to fetch mark employee suggestions:', err);
      setMarkEmployeeSuggestions([]);
    }
  };

  const handleMarkEmployeeNameChange = (value) => {
    const nextModal = {
      ...markModal,
      employee_name: value,
      user_id: '',
    };
    setMarkModal(nextModal);
    setShowMarkEmployeeSuggestions(true);
    fetchMarkEmployeeSuggestions(value, nextModal);
  };

  const selectMarkEmployee = (employee) => {
    setMarkModal(prev => ({
      ...prev,
      user_id: employee.id.toString(),
      employee_name: employee.full_name,
      branch_id: employee.branch_id ? String(employee.branch_id) : prev.branch_id,
      team_id: employee.team_id ? String(employee.team_id) : prev.team_id,
    }));
    setShowMarkEmployeeSuggestions(false);
  };

  const handleMarkBranchChange = (branchId) => {
    const nextModal = {
      ...markModal,
      branch_id: branchId,
      team_id: '',
      user_id: '',
      employee_name: '',
    };
    setMarkModal(nextModal);
    setShowMarkEmployeeSuggestions(true);
    fetchMarkEmployeeSuggestions('', nextModal);
  };

  const handleMarkTeamChange = (teamId) => {
    const nextModal = {
      ...markModal,
      team_id: teamId,
      user_id: '',
      employee_name: '',
    };
    setMarkModal(nextModal);
    setShowMarkEmployeeSuggestions(true);
    fetchMarkEmployeeSuggestions('', nextModal);
  };

  const closeMarkModal = () => {
    setMarkModal(getEmptyMarkModal());
    setMarkEmployeeSuggestions([]);
    setShowMarkEmployeeSuggestions(false);
  };

  const buildAttendanceParams = (sourceFilters = filters) => {
    const params = {};

    if (sourceFilters.quick_filter === 'Today') {
      const today = getTodayDate();
      params.start_date = today;
      params.end_date = today;
    } else {
      if (sourceFilters.start_date || sourceFilters.end_date) {
        if (sourceFilters.start_date) params.start_date = sourceFilters.start_date;
        if (sourceFilters.end_date) params.end_date = sourceFilters.end_date;
      } else {
        const today = getTodayDate();
        params.start_date = today;
        params.end_date = today;
      }
    }

    if (sourceFilters.employee_id) params.user_id = parseInt(sourceFilters.employee_id);
    if (sourceFilters.branch_id) params.branch_id = parseInt(sourceFilters.branch_id);
    if (sourceFilters.team_id) params.team_id = parseInt(sourceFilters.team_id);
    if (sourceFilters.team) params.team = sourceFilters.team;
    if (sourceFilters.record_status && sourceFilters.record_status !== 'All') {
      params.record_status = sourceFilters.record_status;
    }
    if (sourceFilters.work_mode && sourceFilters.work_mode !== 'All') {
      params.work_mode = sourceFilters.work_mode;
    }

    return params;
  };

  // Fetch records
  const fetchRecords = async (sourceFilters = filters) => {
    try {
      setLoading(true);
      setError(null);
      setDateRangeError(null);

      // Validate date range
      if (sourceFilters.start_date && sourceFilters.end_date) {
        if (sourceFilters.start_date > sourceFilters.end_date) {
          setDateRangeError('From Date cannot be greater than To Date.');
          setLoading(false);
          return;
        }
      }

      const params = buildAttendanceParams(sourceFilters);
      const response = await api.get('/attendance/manage', { params });
      const data = response.data || [];
      setRecords(data);
      calculateStats(data);
    } catch (err) {
      if (err.response?.status === 403) {
        setError('You do not have permission to access Attendance Management.');
      } else {
        handleApiError(err, 'Failed to load attendance records');
        setError('Failed to load attendance records');
      }
    } finally {
      setLoading(false);
    }
  };

  // Calculate summary stats
  const calculateStats = (data) => {
    const newStats = {
      total: data.length,
      present: data.filter(r => r.status === 'PRESENT' || r.status === 'PRESENT_WFH').length,
      wfh_pending: data.filter(r => r.status === 'WFH_PENDING').length,
      absent: data.filter(r => r.status === 'ABSENT').length,
      on_leave: data.filter(r => r.status === 'ON_LEAVE').length,
    };
    setStats(newStats);
  };

  // Handle filter change
  const handleFilterChange = (field, value) => {
    setFilters(prev => {
      const nextFilters = { ...prev, [field]: value };
      if (field === 'branch_id') {
        nextFilters.team_id = '';
        nextFilters.employee_name = '';
        nextFilters.employee_id = '';
      }
      if (field === 'team_id') {
        nextFilters.employee_name = '';
        nextFilters.employee_id = '';
      }
      return nextFilters;
    });
  };

  // Handle quick filter change - immediately fetch records with new date range
  const handleQuickFilterChange = (value) => {
    const nextFilters = {
      ...filters,
      quick_filter: value,
    };
    if (value === 'Today') {
      nextFilters.start_date = '';
      nextFilters.end_date = '';
    }
    if (value === 'Custom' && !nextFilters.start_date && !nextFilters.end_date) {
      const today = getTodayDate();
      nextFilters.start_date = today;
      nextFilters.end_date = today;
    }
    setFilters(nextFilters);
    fetchRecords(nextFilters);
  };

  // Apply filters
  const handleApplyFilters = () => {
    fetchRecords();
  };

  // Reset filters
  const handleResetFilters = () => {
    const resetFilters = {
      quick_filter: 'Today',
      start_date: '',
      end_date: '',
      employee_name: '',
      employee_id: '',
      branch_id: '',
      team_id: '',
      team: '',
      record_status: 'All',
      work_mode: 'All',
    };
    setFilters(resetFilters);
    setDateRangeError(null);
    fetchRecords(resetFilters);
  };

  // CSV Export handler
  const handleExportSummaryCSV = async () => {
    try {
      // Validate date range
      if (filters.start_date && filters.end_date) {
        if (filters.start_date > filters.end_date) {
          handleApiError(new Error('From Date cannot be greater than To Date.'));
          return;
        }
      }

      const params = new URLSearchParams();

      const filterParams = buildAttendanceParams(filters);
      Object.entries(filterParams).forEach(([key, value]) => {
        params.append(key, String(value));
      });

      const response = await api.get(`/attendance/export-summary-csv?${params.toString()}`, {
        responseType: 'blob'
      });

      // Create download link (use IST date for filename)
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `attendance_summary_${getTodayDate()}.csv`);
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
      showSuccess('Summary CSV exported successfully', 'Export Success');
    } catch (err) {
      handleApiError(err, 'Failed to export summary CSV');
    }
  };

  // Approve WFH
  const handleApproveWFH = async (recordId) => {
    try {
      setLoading(true);
      await api.post(`/attendance/${recordId}/approve-wfh`);
      showSuccess('WFH request approved successfully', 'WFH Approved');
      fetchRecords();
    } catch (err) {
      handleApiError(err, 'Failed to approve WFH request');
    } finally {
      setLoading(false);
    }
  };

  // Reject WFH
  const handleRejectWFH = async () => {
    try {
      setLoading(true);
      await api.post(`/attendance/${rejectModal.recordId}/reject-wfh`, {
        admin_remark: rejectModal.remark || null,
      });
      showSuccess('WFH request rejected', 'WFH Rejected');
      setRejectModal({ open: false, recordId: null, remark: '' });
      fetchRecords();
    } catch (err) {
      handleApiError(err, 'Failed to reject WFH request');
    } finally {
      setLoading(false);
    }
  };

  // Mark absent
  const handleMarkAbsent = async () => {
    if (!markModal.user_id || !markModal.date) {
      handleApiError(new Error('Please fill in all required fields'), 'Invalid Input');
      return;
    }

    try {
      setLoading(true);
      await api.post('/attendance/mark-absent', {
        user_id: parseInt(markModal.user_id),
        date: markModal.date,
        admin_remark: markModal.remark || null,
      });
      showSuccess('Employee marked absent', 'Marked Absent');
      closeMarkModal();
      fetchRecords();
    } catch (err) {
      handleApiError(err, 'Failed to mark absent');
    } finally {
      setLoading(false);
    }
  };

  // Mark leave
  const handleMarkLeave = async () => {
    if (!markModal.user_id || !markModal.date) {
      handleApiError(new Error('Please fill in all required fields'), 'Invalid Input');
      return;
    }

    try {
      setLoading(true);
      await api.post('/attendance/mark-leave', {
        user_id: parseInt(markModal.user_id),
        date: markModal.date,
        admin_remark: markModal.remark || null,
      });
      showSuccess('Employee marked on leave', 'Marked Leave');
      closeMarkModal();
      fetchRecords();
    } catch (err) {
      handleApiError(err, 'Failed to mark leave');
    } finally {
      setLoading(false);
    }
  };

  // Load records on mount
  useEffect(() => {
    fetchRecords();
    fetchFilterOptions();
  }, []);

  if (error && typeof error === 'string' && error.toLowerCase().includes('permission')) {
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
            You do not have permission to access Attendance Management.
          </p>
          <a href="/dashboard" className="btn btn-primary">
            Go to Dashboard
          </a>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      className="attendance-management-container"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
    >
      {/* Header */}
      <div className="page-header">
        <h1 className="page-title">📊 Attendance Management</h1>
        <p className="page-subtitle">Manage employee attendance records</p>
      </div>

      {/* Quick Filter - Above Summary Cards */}
      <motion.div
        className="quick-filter-row"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.05 }}
      >
        <div className="quick-filter-label">Quick Filter:</div>
        <select
          value={filters.quick_filter}
          onChange={(e) => handleQuickFilterChange(e.target.value)}
          className="quick-filter-select"
        >
          <option value="Today">Today</option>
          <option value="Custom">Custom Date Range</option>
        </select>
      </motion.div>

      {/* Summary Stats */}
      <motion.div
        className="summary-cards"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
      >
        <div className="stat-card">
          <div className="stat-value">{stats.total}</div>
          <div className="stat-label">Total Records</div>
        </div>
        <div className="stat-card present">
          <div className="stat-value">{stats.present}</div>
          <div className="stat-label">Present</div>
        </div>
        <div className="stat-card pending">
          <div className="stat-value">{stats.wfh_pending}</div>
          <div className="stat-label">WFH Pending</div>
        </div>
        <div className="stat-card absent">
          <div className="stat-value">{stats.absent}</div>
          <div className="stat-label">Absent</div>
        </div>
        <div className="stat-card leave">
          <div className="stat-value">{stats.on_leave}</div>
          <div className="stat-label">On Leave</div>
        </div>
      </motion.div>

      {/* Filters */}
      <motion.div
        className="filter-card"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
      >
        <h3 className="filter-title">🔍 Filters</h3>
        {dateRangeError && (
          <div className="filter-error">{dateRangeError}</div>
        )}
        <div className="filter-group">
          {/* Row 1: From Date, To Date, Employee Name */}
          <div className="filter-row">
            <div className="filter-item">
              <label>From Date</label>
              <input
                type="date"
                value={filters.start_date}
                onChange={(e) => handleFilterChange('start_date', e.target.value)}
                disabled={filters.quick_filter !== 'Custom'}
              />
            </div>

            <div className="filter-item">
              <label>To Date</label>
              <input
                type="date"
                value={filters.end_date}
                onChange={(e) => handleFilterChange('end_date', e.target.value)}
                disabled={filters.quick_filter !== 'Custom'}
              />
            </div>

            <div className="filter-item filter-autocomplete">
              <label>Employee Name</label>
              <div className="autocomplete-wrapper">
                <input
                  type="text"
                  placeholder="Search employee..."
                  value={filters.employee_name}
                  onChange={(e) => handleEmployeeNameChange(e.target.value)}
                  onFocus={() => filters.employee_name && setShowSuggestions(true)}
                />
                {showSuggestions && employeeSuggestions.length > 0 && (
                  <div className="autocomplete-suggestions">
                    {employeeSuggestions.map((emp) => (
                      <div
                        key={emp.id}
                        className="autocomplete-item"
                        onClick={() => selectEmployee(emp)}
                      >
                        <div className="autocomplete-name">{emp.full_name}</div>
                        <div className="autocomplete-email">{emp.email}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Row 2: Branch, Team, Status */}
          <div className="filter-row">
            <div className="filter-item">
              <label>Branch</label>
              <select
                value={filters.branch_id}
                onChange={(e) => handleFilterChange('branch_id', e.target.value)}
              >
                <option value="">All Branches</option>
                {branchOptions.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="filter-item">
              <label>Team</label>
              <select
                value={filters.team_id}
                onChange={(e) => handleFilterChange('team_id', e.target.value)}
              >
                <option value="">All Teams</option>
                {getTeamsForBranch(filters.branch_id).map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="filter-item">
              <label>Status</label>
              <select
                value={filters.record_status}
                onChange={(e) => handleFilterChange('record_status', e.target.value)}
              >
                <option value="All">All Statuses</option>
                <option value="PRESENT">Present</option>
                <option value="PRESENT_WFH">Present WFH</option>
                <option value="WFH_PENDING">WFH Pending</option>
                <option value="WFH_REJECTED">WFH Rejected</option>
                <option value="ABSENT">Absent</option>
                <option value="HALF_DAY">Half Day</option>
                <option value="ON_LEAVE">On Leave</option>
              </select>
            </div>
          </div>

          {/* Row 3: Work Mode */}
          <div className="filter-row filter-row-single">
            <div className="filter-item">
              <label>Work Mode</label>
              <select
                value={filters.work_mode}
                onChange={(e) => handleFilterChange('work_mode', e.target.value)}
              >
                <option value="All">All Modes</option>
                <option value="OFFICE">Office</option>
                <option value="WFH">Work From Home</option>
              </select>
            </div>
          </div>

          {/* Row 3: Buttons */}
          <div className="filter-actions">
            <button
              className="btn btn-primary"
              onClick={handleApplyFilters}
              disabled={loading}
            >
              Apply Filters
            </button>
            <button
              className="btn btn-secondary"
              onClick={handleResetFilters}
              disabled={loading}
            >
              Reset
            </button>
            <button
              className="btn btn-accent"
              onClick={handleExportSummaryCSV}
              disabled={loading}
              title="Download summary attendance CSV"
            >
              📥 Summary CSV
            </button>
          </div>
        </div>
      </motion.div>

      {/* Action Buttons */}
      <motion.div
        className="action-buttons"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
      >
        <button
          className="btn btn-accent"
          onClick={() => setMarkModal(getEmptyMarkModal('absent', true))}
          disabled={loading}
        >
          📋 Mark Absent
        </button>
        <button
          className="btn btn-accent"
          onClick={() => setMarkModal(getEmptyMarkModal('leave', true))}
          disabled={loading}
        >
          🏖️ Mark Leave
        </button>
      </motion.div>

      {/* Records Table */}
      <motion.div
        className="records-card"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
      >
        <h3 className="card-title">📋 Attendance Records</h3>

        {loading && !records.length ? (
          <div className="loading">
            <div className="spinner"></div>
            <p>Loading attendance records...</p>
          </div>
        ) : records.length === 0 ? (
          <div className="empty-state">
            <p>📭 No attendance records found.</p>
            <p className="empty-hint">Adjust filters or add attendance records.</p>
          </div>
        ) : (
          <div className="table-wrapper">
            <table className="records-table">
              <thead>
                <tr>
                  <th>Employee Name</th>
                  <th>Email</th>
                  <th>Team</th>
                  <th>Date</th>
                  <th>Work Mode</th>
                  <th>Status</th>
                  <th>Check In</th>
                  <th>Check Out</th>
                  <th>Total Time</th>
                  <th>WFH Reason</th>
                  <th>Admin Remark</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {records.map((record) => (
                  <tr key={record?.id || Math.random()}>
                    <td>{record?.employee_name || 'N/A'}</td>
                    <td>{record?.employee_email || 'N/A'}</td>
                    <td>{record?.employee_team || 'N/A'}</td>
                    <td>{formatDateDisplay(record?.date)}</td>
                    <td>
                      <span className={`badge ${record?.work_mode === 'WFH' ? 'badge-wfh' : 'badge-office'}`}>
                        {record?.work_mode === 'WFH' ? '🏠 WFH' : '🏢 Office'}
                      </span>
                    </td>
                    <td>
                      <span className={`badge badge-${(record?.status || '').toLowerCase().replace(/_/g, '-')}`}>
                        {record?.status?.replace(/_/g, ' ') || 'N/A'}
                      </span>
                    </td>
                    <td>{record?.check_in_time ? formatTime(record.check_in_time) : 'N/A'}</td>
                    <td>{record?.check_out_time ? formatTime(record.check_out_time) : 'N/A'}</td>
                    <td>{formatDuration(record?.total_work_seconds || 0)}</td>
                    <td className="wfh-reason">{record?.wfh_reason || 'N/A'}</td>
                    <td className="remark-cell">{record?.admin_remark || 'N/A'}</td>
                    <td className="actions-cell">
                      {record?.status === 'WFH_PENDING' && (
                        <>
                          <button
                            className="action-btn approve"
                            onClick={() => handleApproveWFH(record.id)}
                            disabled={loading}
                            title="Approve WFH"
                          >
                            ✓
                          </button>
                          <button
                            className="action-btn reject"
                            onClick={() => setRejectModal({ open: true, recordId: record.id, remark: '' })}
                            disabled={loading}
                            title="Reject WFH"
                          >
                            ✕
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </motion.div>

      {/* Reject WFH Modal */}
      {rejectModal.open && (
        <div className="modal-overlay" onClick={() => setRejectModal({ ...rejectModal, open: false })}>
          <motion.div
            className="modal-content"
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.3 }}
          >
            <h3>Reject WFH Request</h3>
            <div className="form-group">
              <label>Admin Remark (optional)</label>
              <textarea
                value={rejectModal.remark}
                onChange={(e) => setRejectModal({ ...rejectModal, remark: e.target.value })}
                placeholder="Enter reason for rejection..."
                rows="3"
              />
            </div>
            <div className="modal-actions">
              <button
                className="btn btn-danger"
                onClick={handleRejectWFH}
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

      {/* Mark Absent/Leave Modal */}
      {markModal.open && (
        <div className="modal-overlay" onClick={closeMarkModal}>
          <motion.div
            className="modal-content"
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.3 }}
          >
            <h3>{markModal.type === 'absent' ? 'Mark Employee Absent' : 'Mark Employee on Leave'}</h3>
            <div className="form-row modal-filter-row">
              <div className="form-group">
                <label>Branch</label>
                <select
                  value={markModal.branch_id}
                  onChange={(e) => handleMarkBranchChange(e.target.value)}
                >
                  <option value="">All Branches</option>
                  {branchOptions.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label>Team</label>
                <select
                  value={markModal.team_id}
                  onChange={(e) => handleMarkTeamChange(e.target.value)}
                >
                  <option value="">All Teams</option>
                  {getTeamsForBranch(markModal.branch_id).map((team) => (
                    <option key={team.id} value={team.id}>
                      {team.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-group">
              <label>Employee Name *</label>
              <div className="autocomplete-wrapper modal-autocomplete">
                <input
                  type="text"
                  value={markModal.employee_name}
                  onChange={(e) => handleMarkEmployeeNameChange(e.target.value)}
                  onFocus={() => {
                    setShowMarkEmployeeSuggestions(true);
                    fetchMarkEmployeeSuggestions(markModal.employee_name, markModal);
                  }}
                  placeholder="Type employee name..."
                  autoComplete="off"
                />
                {showMarkEmployeeSuggestions && markEmployeeSuggestions.length > 0 && (
                  <div className="autocomplete-suggestions modal-suggestions">
                    {markEmployeeSuggestions.map((emp) => (
                      <button
                        key={emp.id}
                        type="button"
                        className="autocomplete-item modal-autocomplete-item"
                        onClick={() => selectMarkEmployee(emp)}
                      >
                        <div className="autocomplete-name">{emp.full_name}</div>
                        <div className="autocomplete-email">
                          {emp.email}
                          {emp.branch_name ? ` | ${emp.branch_name}` : ''}
                          {emp.team_name ? ` | ${emp.team_name}` : ''}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {!markModal.user_id && markModal.employee_name && (
                <div className="field-hint warning">Select employee from suggestions.</div>
              )}
            </div>
            <div className="form-group">
              <label>Date *</label>
              <input
                type="date"
                value={markModal.date}
                onChange={(e) => setMarkModal({ ...markModal, date: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label>Admin Remark (optional)</label>
              <textarea
                value={markModal.remark}
                onChange={(e) => setMarkModal({ ...markModal, remark: e.target.value })}
                placeholder="Enter remark..."
                rows="2"
              />
            </div>
            <div className="modal-actions">
              <button
                className="btn btn-primary"
                onClick={markModal.type === 'absent' ? handleMarkAbsent : handleMarkLeave}
                disabled={loading}
              >
                {markModal.type === 'absent' ? 'Mark Absent' : 'Mark Leave'}
              </button>
              <button
                className="btn btn-secondary"
                onClick={closeMarkModal}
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

export default AttendanceManagement;
