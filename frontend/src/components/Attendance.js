import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { handleApiError, showSuccess } from '../utils/errorHandler';
import { formatDateTime, formatDate, formatTime, formatDuration } from '../utils/dateUtils';
import api from '../services/api';
import '../styles/attendance.css';

const Attendance = () => {
  const { user } = useAuth();

  // Today's attendance state
  const [todayRecord, setTodayRecord] = useState(null);
  const [todayStatus, setTodayStatus] = useState('NOT_CHECKED_IN');
  const [loadingToday, setLoadingToday] = useState(true);

  // Check-in form state
  const [workMode, setWorkMode] = useState('OFFICE');
  const [wfhReason, setWfhReason] = useState('');
  const [loadingCheckIn, setLoadingCheckIn] = useState(false);
  const [loadingCheckOut, setLoadingCheckOut] = useState(false);

  // History error state
  const [historyError, setHistoryError] = useState(null);

  // Request form state
  const [requestForm, setRequestForm] = useState({
    request_type: 'WFH',
    request_date: '',
    reason: '',
    other_request_text: '',
  });
  const [loadingRequest, setLoadingRequest] = useState(false);
  const [requestError, setRequestError] = useState(null);

  // My Requests state
  const [myRequests, setMyRequests] = useState([]);
  const [loadingMyRequests, setLoadingMyRequests] = useState(true);
  const [myRequestsError, setMyRequestsError] = useState(null);

  // Fetch today's attendance on mount
  useEffect(() => {
    fetchTodayAttendance();
    fetchMyRequests();
  }, []);

  const fetchTodayAttendance = async () => {
    try {
      setLoadingToday(true);
      const response = await api.get('/attendance/today');
      setTodayRecord(response.data.record);
      setTodayStatus(response.data.status);
    } catch (err) {
      console.error('Failed to fetch today attendance:', err);
      setTodayRecord(null);
      setTodayStatus('NOT_CHECKED_IN');
    } finally {
      setLoadingToday(false);
    }
  };


  const fetchMyRequests = async () => {
    try {
      setLoadingMyRequests(true);
      setMyRequestsError(null);
      const response = await api.get('/attendance/my-requests');
      setMyRequests(response.data.requests || []);
    } catch (err) {
      console.error('Failed to fetch requests:', err);
      setMyRequestsError('Failed to load requests');
      setMyRequests([]);
    } finally {
      setLoadingMyRequests(false);
    }
  };

  const handleCheckIn = async (e) => {
    e.preventDefault();

    // Validate WFH reason
    if (workMode === 'WFH' && (!wfhReason || !wfhReason.trim())) {
      handleApiError(new Error('WFH reason is required'));
      return;
    }

    try {
      setLoadingCheckIn(true);
      const payload = { work_mode: workMode };
      if (workMode === 'WFH') {
        payload.wfh_reason = wfhReason;
      }

      await api.post('/attendance/check-in', payload);
      showSuccess('Checked in successfully!', 'Check In');

      // Refresh data
      await fetchTodayAttendance();

      // Reset form
      setWorkMode('OFFICE');
      setWfhReason('');
    } catch (err) {
      handleApiError(err, 'Failed to check in');
    } finally {
      setLoadingCheckIn(false);
    }
  };

  const handleCheckOut = async (e) => {
    e.preventDefault();

    try {
      setLoadingCheckOut(true);
      await api.post('/attendance/check-out');
      showSuccess('Checked out successfully!', 'Check Out');

      // Refresh data
      await fetchTodayAttendance();
    } catch (err) {
      handleApiError(err, 'Failed to check out');
    } finally {
      setLoadingCheckOut(false);
    }
  };

  const handleCreateRequest = async (e) => {
    e.preventDefault();

    // Validate required fields
    if (!requestForm.request_type || !requestForm.request_date || !requestForm.reason) {
      handleApiError(new Error('Request Type, Date, and Reason are required'));
      return;
    }

    if (requestForm.request_type === 'OTHER' && !requestForm.other_request_text) {
      handleApiError(new Error('Other Request field is required when type is Other'));
      return;
    }

    try {
      setLoadingRequest(true);
      setRequestError(null);

      const payload = {
        request_type: requestForm.request_type,
        request_date: requestForm.request_date,
        reason: requestForm.reason,
      };

      if (requestForm.request_type === 'OTHER') {
        payload.other_request_text = requestForm.other_request_text;
      }

      await api.post('/attendance/requests', payload);
      showSuccess('Request created successfully!', 'Request Submitted');

      // Reset form
      setRequestForm({
        request_type: 'WFH',
        request_date: '',
        reason: '',
        other_request_text: '',
      });

      // Refresh requests
      await fetchMyRequests();
    } catch (err) {
      const errorMsg = err.response?.data?.detail || err.message || 'Failed to create request';
      setRequestError(errorMsg);
      handleApiError(err, errorMsg);
    } finally {
      setLoadingRequest(false);
    }
  };

  const canCheckIn = !todayRecord || !todayRecord.check_in_time;
  const canCheckOut = todayRecord && todayRecord.check_in_time && !todayRecord.check_out_time;

  const containerVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.5, ease: 'easeOut' },
    },
  };

  const cardVariants = {
    hidden: { opacity: 0, y: 10 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.4, ease: 'easeOut' },
    },
  };

  // Get today's date
  const today = new Date();
  const todayDateStr = today.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  });

  return (
    <motion.div
      className="attendance-container"
      variants={containerVariants}
      initial="hidden"
      animate="visible"
    >
      <div className="attendance-header">
        <h1>📍 Attendance</h1>
        <p className="subtitle">Track your attendance and work hours</p>
      </div>

      {/* Today's Attendance Card */}
      <motion.div className="card today-card" variants={cardVariants}>
        <div className="card-header">
          <h2>Today's Attendance</h2>
          <span className="date-badge">{todayDateStr}</span>
        </div>

        {loadingToday ? (
          <div className="loading">
            <div className="spinner-small"></div>
            <p>Loading today's attendance...</p>
          </div>
        ) : (
          <div className="attendance-grid">
            <div className="attendance-item">
              <span className="label">Status</span>
              <span className={`value status-${todayStatus.toLowerCase()}`}>
                {todayStatus === 'NOT_CHECKED_IN' && '🔴 Not Checked In'}
                {todayStatus === 'CHECKED_IN' && '🟡 Checked In'}
                {todayStatus === 'CHECKED_OUT' && '🟢 Checked Out'}
              </span>
            </div>

            <div className="attendance-item">
              <span className="label">Work Mode</span>
              <span className="value">
                {todayRecord?.work_mode === 'OFFICE' ? '🏢 Office' : '🏠 WFH'}
              </span>
            </div>

            <div className="attendance-item">
              <span className="label">Check In Time</span>
              <span className="value">
                {todayRecord?.check_in_time ? formatTime(todayRecord.check_in_time) : 'N/A'}
              </span>
            </div>

            <div className="attendance-item">
              <span className="label">Check Out Time</span>
              <span className="value">
                {todayRecord?.check_out_time ? formatTime(todayRecord.check_out_time) : 'N/A'}
              </span>
            </div>

            <div className="attendance-item">
              <span className="label">Total Work Time</span>
              <span className="value">
                {formatDuration(todayRecord?.total_work_seconds || 0)}
              </span>
            </div>

            {todayRecord?.wfh_reason && (
              <div className="attendance-item full-width">
                <span className="label">WFH Reason</span>
                <span className="value">{todayRecord.wfh_reason}</span>
              </div>
            )}
          </div>
        )}
      </motion.div>

      {/* Check-In / Check-Out Card */}
      <motion.div className="card checkin-card" variants={cardVariants}>
        <div className="card-header">
          <h2>Check In / Check Out</h2>
        </div>

        <div className="checkin-form">
          <div className="form-group">
            <label htmlFor="workMode">Work Mode</label>
            <select
              id="workMode"
              value={workMode}
              onChange={(e) => setWorkMode(e.target.value)}
              disabled={!canCheckIn || loadingCheckIn}
              className="form-select"
            >
              <option value="OFFICE">🏢 Office</option>
              <option value="WFH">🏠 Work From Home</option>
            </select>
          </div>

          {workMode === 'WFH' && (
            <div className="form-group">
              <label htmlFor="wfhReason">WFH Reason *</label>
              <textarea
                id="wfhReason"
                value={wfhReason}
                onChange={(e) => setWfhReason(e.target.value)}
                disabled={!canCheckIn || loadingCheckIn}
                placeholder="Enter reason for working from home..."
                className="form-textarea"
              />
              <small className="form-help">Required for WFH check-in</small>
            </div>
          )}

          <div className="button-group">
            <button
              onClick={handleCheckIn}
              disabled={!canCheckIn || loadingCheckIn}
              className="btn btn-primary btn-checkin"
            >
              {loadingCheckIn ? 'Checking In...' : '✅ Check In'}
            </button>

            <button
              onClick={handleCheckOut}
              disabled={!canCheckOut || loadingCheckOut}
              className="btn btn-danger btn-checkout"
            >
              {loadingCheckOut ? 'Checking Out...' : '⏹️ Check Out'}
            </button>
          </div>

          {!canCheckIn && todayRecord?.check_in_time && (
            <div className="info-message">
              <span>✓ You have already checked in today</span>
            </div>
          )}

          {!canCheckOut && !canCheckIn && todayRecord?.check_out_time && (
            <div className="info-message">
              <span>✓ You have already checked out today</span>
            </div>
          )}
        </div>
      </motion.div>

      {/* Raise Request Card */}
      <motion.div className="card request-card" variants={cardVariants}>
        <div className="card-header">
          <h2>🙋 Raise Request</h2>
        </div>

        {requestError && (
          <div className="alert alert-error">{requestError}</div>
        )}

        <form onSubmit={handleCreateRequest} className="request-form">
          <div className="form-group">
            <label htmlFor="requestType">Request Type *</label>
            <select
              id="requestType"
              value={requestForm.request_type}
              onChange={(e) => setRequestForm({ ...requestForm, request_type: e.target.value })}
              disabled={loadingRequest}
              className="form-select"
            >
              <option value="WFH">WFH</option>
              <option value="HALF_DAY">Half Day</option>
              <option value="LEAVE">Leave</option>
              <option value="OTHER">Other</option>
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="requestDate">Request Date *</label>
            <input
              id="requestDate"
              type="date"
              value={requestForm.request_date}
              onChange={(e) => setRequestForm({ ...requestForm, request_date: e.target.value })}
              disabled={loadingRequest}
              className="form-input"
            />
          </div>

          <div className="form-group">
            <label htmlFor="reason">Reason *</label>
            <textarea
              id="reason"
              value={requestForm.reason}
              onChange={(e) => setRequestForm({ ...requestForm, reason: e.target.value })}
              disabled={loadingRequest}
              placeholder="Enter reason for your request..."
              className="form-textarea"
            />
          </div>

          {requestForm.request_type === 'OTHER' && (
            <div className="form-group">
              <label htmlFor="otherRequest">Other Request / Request Title *</label>
              <textarea
                id="otherRequest"
                value={requestForm.other_request_text}
                onChange={(e) => setRequestForm({ ...requestForm, other_request_text: e.target.value })}
                disabled={loadingRequest}
                placeholder="Describe your request..."
                className="form-textarea"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={loadingRequest}
            className="btn btn-primary btn-submit"
          >
            {loadingRequest ? 'Submitting...' : '📤 Submit Request'}
          </button>
        </form>
      </motion.div>

      {/* My Requests Table */}
      <motion.div className="card requests-table-card" variants={cardVariants}>
        <div className="card-header">
          <h2>My Requests</h2>
        </div>

        {loadingMyRequests ? (
          <div className="loading">
            <div className="spinner-small"></div>
            <p>Loading your requests...</p>
          </div>
        ) : myRequestsError ? (
          <div className="alert alert-error">{myRequestsError}</div>
        ) : myRequests.length === 0 ? (
          <div className="empty-state">
            <p>📭 No requests found.</p>
            <small>Your attendance requests will appear here once you submit one.</small>
          </div>
        ) : (
          <div className="table-wrapper">
            <table className="requests-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Request Type</th>
                  <th>Reason</th>
                  <th>Other Request</th>
                  <th>Status</th>
                  <th>Admin Remark</th>
                  <th>Requested At</th>
                  <th>Reviewed At</th>
                </tr>
              </thead>
              <tbody>
                {myRequests.map((request) => (
                  <tr key={request.id}>
                    <td>{formatDate(request.request_date)}</td>
                    <td>
                      <span className="badge badge-type">{request.request_type}</span>
                    </td>
                    <td className="reason-cell">{request.reason}</td>
                    <td className="other-cell">{request.other_request_text || '—'}</td>
                    <td>
                      <span className={`badge badge-${request.status.toLowerCase()}`}>
                        {request.status}
                      </span>
                    </td>
                    <td className="remark-cell">{request.admin_remark || '—'}</td>
                    <td>{formatDate(request.created_at)}</td>
                    <td>{request.reviewed_at ? formatDate(request.reviewed_at) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </motion.div>

      {/* Attendance History - Today Only */}
      <motion.div className="card history-card" variants={cardVariants}>
        <div className="card-header">
          <h2>Today's Attendance Details</h2>
          <span className="subtitle-small">Complete record for {todayDateStr}</span>
        </div>

        {loadingToday ? (
          <div className="loading">
            <div className="spinner-small"></div>
            <p>Loading attendance record...</p>
          </div>
        ) : historyError ? (
          <div className="alert alert-error">{historyError}</div>
        ) : !todayRecord ? (
          <div className="empty-state">
            <p>📋 No attendance record for today.</p>
            <small>Your attendance will be recorded once you check in.</small>
          </div>
        ) : (
          <div className="table-wrapper">
            <table className="attendance-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Work Mode</th>
                  <th>Status</th>
                  <th>Check In</th>
                  <th>Check Out</th>
                  <th>Total Work Time</th>
                  <th>WFH Reason</th>
                </tr>
              </thead>
              <tbody>
                <tr key={todayRecord.id}>
                  <td>{formatDate(todayRecord.date || null)}</td>
                  <td>
                    <span className="badge badge-workmode">
                      {todayRecord?.work_mode === 'OFFICE' ? '🏢 Office' : '🏠 WFH'}
                    </span>
                  </td>
                  <td>
                    <span className={`badge badge-status badge-${(todayRecord?.status || '').toLowerCase().replace(/_/g, '-')}`}>
                      {todayRecord?.status?.replace(/_/g, ' ') || 'N/A'}
                    </span>
                  </td>
                  <td>{formatTime(todayRecord?.check_in_time || null)}</td>
                  <td>{formatTime(todayRecord?.check_out_time || null)}</td>
                  <td>
                    <span className="duration">
                      {formatDuration(todayRecord?.total_work_seconds || 0)}
                    </span>
                  </td>
                  <td className="wfh-reason">
                    {todayRecord?.wfh_reason || '—'}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
};

export default Attendance;
