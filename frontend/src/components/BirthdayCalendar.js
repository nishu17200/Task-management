import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { handleApiError, showSuccess } from '../utils/errorHandler';
import api from '../services/api';
import '../styles/birthday-calendar.css';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const BirthdayCalendar = () => {
  // Get current month in IST (Asia/Kolkata) for consistency
  const getISTMonth = () => {
    const istFormatter = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      month: 'numeric',
    });
    return parseInt(istFormatter.format(new Date()));
  };

  const [selectedMonth, setSelectedMonth] = useState(getISTMonth());
  const [birthdays, setBirthdays] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchBirthdays();
  }, [selectedMonth]);

  const fetchBirthdays = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await api.get('/users/birthdays', {
        params: { month: selectedMonth }
      });
      setBirthdays(response.data);
    } catch (err) {
      const errorMsg = err.response?.data?.detail || err.message || 'Failed to load birthdays';
      setError(errorMsg);
      handleApiError(err, 'Failed to load birthdays');
      setBirthdays([]);
    } finally {
      setLoading(false);
    }
  };

  const todaysBirthdays = birthdays.filter(b => b.is_today);
  const otherBirthdays = birthdays.filter(b => !b.is_today);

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

  return (
    <motion.div
      className="birthday-container"
      variants={containerVariants}
      initial="hidden"
      animate="visible"
    >
      <div className="birthday-header">
        <h1>🎂 Birthday Calendar</h1>
        <p className="subtitle">See all team member birthdays</p>
      </div>

      {/* Month Selector Card */}
      <motion.div className="card selector-card" variants={cardVariants}>
        <div className="form-group">
          <label htmlFor="monthSelect">Select Month</label>
          <select
            id="monthSelect"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(parseInt(e.target.value))}
            className="month-select"
            disabled={loading}
          >
            {MONTHS.map((month, index) => (
              <option key={index} value={index + 1}>
                {month}
              </option>
            ))}
          </select>
        </div>
      </motion.div>

      {/* Error Message */}
      {error && (
        <motion.div
          className="alert alert-error"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
        >
          ⚠️ {error}
        </motion.div>
      )}

      {/* Loading State */}
      {loading && (
        <motion.div
          className="loading"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
        >
          <div className="spinner-small"></div>
          <p>Loading birthdays...</p>
        </motion.div>
      )}

      {/* Today's Birthdays */}
      {!loading && todaysBirthdays.length > 0 && (
        <motion.div className="card today-birthdays-card" variants={cardVariants}>
          <div className="card-header">
            <h2>🎉 Today's Birthdays</h2>
          </div>
          <div className="birthdays-list">
            {todaysBirthdays.map((birthday) => (
              <motion.div
                key={birthday.id}
                className="birthday-item today"
                whileHover={{ scale: 1.02 }}
              >
                <div className="birthday-info">
                  <div className="birthday-name">{birthday.full_name}</div>
                  <div className="birthday-team">{birthday.team || 'No Team'}</div>
                </div>
                <div className="birthday-date">
                  <span className="today-badge">🎂 Today</span>
                </div>
              </motion.div>
            ))}
          </div>
        </motion.div>
      )}

      {/* Birthdays List Card */}
      <motion.div className="card birthdays-card" variants={cardVariants}>
        <div className="card-header">
          <h2>{MONTHS[selectedMonth - 1]}'s Birthdays</h2>
        </div>

        {!loading && birthdays.length === 0 ? (
          <div className="empty-state">
            <p>🎈 No birthdays found for this month.</p>
          </div>
        ) : !loading ? (
          <div className="birthdays-list">
            {otherBirthdays.map((birthday) => (
              <motion.div
                key={birthday.id}
                className="birthday-item"
                whileHover={{ scale: 1.02 }}
              >
                <div className="birthday-info">
                  <div className="birthday-name">{birthday.full_name}</div>
                  <div className="birthday-team">{birthday.team || 'No Team'}</div>
                </div>
                <div className="birthday-date">
                  <span className="date-badge">{birthday.birthday_display}</span>
                </div>
              </motion.div>
            ))}
          </div>
        ) : null}
      </motion.div>

      {/* Statistics */}
      {!loading && birthdays.length > 0 && (
        <motion.div className="stats-card" variants={cardVariants}>
          <div className="stat-item">
            <span className="stat-label">Total Birthdays This Month</span>
            <span className="stat-value">{birthdays.length}</span>
          </div>
        </motion.div>
      )}
    </motion.div>
  );
};

export default BirthdayCalendar;
