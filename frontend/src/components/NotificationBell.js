import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Bell } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import '../styles/notification-bell.css';

const PANEL_MARGIN = 12;

const NotificationBell = ({ isAuthenticated }) => {
  const navigate = useNavigate();
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState([]);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [panelStyle, setPanelStyle] = useState({});
  const panelRef = useRef(null);
  const bellRef = useRef(null);
  const pollIntervalRef = useRef(null);

  const updatePanelPosition = useCallback(() => {
    if (!bellRef.current || typeof window === 'undefined') return;

    const rect = bellRef.current.getBoundingClientRect();
    const panelWidth = Math.min(380, window.innerWidth - PANEL_MARGIN * 2);
    const left = Math.min(
      Math.max(PANEL_MARGIN, rect.right - panelWidth),
      window.innerWidth - panelWidth - PANEL_MARGIN
    );
    const top = Math.min(rect.bottom + PANEL_MARGIN, window.innerHeight - 120);
    const availableHeight = window.innerHeight - top - PANEL_MARGIN;

    setPanelStyle({
      position: 'fixed',
      top: `${top}px`,
      left: `${left}px`,
      right: 'auto',
      width: `${panelWidth}px`,
      maxHeight: `${Math.max(260, Math.min(500, availableHeight))}px`,
      marginTop: 0,
      zIndex: 2147483647,
    });
  }, []);

  const fetchUnreadCount = useCallback(async () => {
    if (!isAuthenticated) return;

    try {
      const response = await api.get('/notifications/unread-count');
      setUnreadCount(response.data.unread_count || 0);
      setError(null);
    } catch (err) {
      console.warn('Failed to fetch unread count:', err.message);
    }
  }, [isAuthenticated]);

  const fetchNotifications = useCallback(async () => {
    if (!isAuthenticated) return;

    setLoading(true);
    try {
      const response = await api.get('/notifications', {
        params: { limit: 50 },
      });
      setNotifications(Array.isArray(response.data) ? response.data : []);
      setError(null);
    } catch (err) {
      const errorMsg = err.response?.data?.detail || err.message || 'Failed to load notifications';
      setError(errorMsg);
      console.error('Fetch notifications error:', errorMsg);
      setNotifications([]);
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) return undefined;

    fetchUnreadCount();
    pollIntervalRef.current = setInterval(fetchUnreadCount, 60000);

    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
      }
    };
  }, [fetchUnreadCount, isAuthenticated]);

  useEffect(() => {
    if (!isOpen) return undefined;

    const handleClickOutside = (event) => {
      const clickedPanel = panelRef.current?.contains(event.target);
      const clickedBell = bellRef.current?.contains(event.target);
      if (!clickedPanel && !clickedBell) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;

    updatePanelPosition();
    window.addEventListener('resize', updatePanelPosition);
    window.addEventListener('scroll', updatePanelPosition, true);

    return () => {
      window.removeEventListener('resize', updatePanelPosition);
      window.removeEventListener('scroll', updatePanelPosition, true);
    };
  }, [isOpen, updatePanelPosition]);

  const handleBellClick = () => {
    const nextOpen = !isOpen;
    if (nextOpen) {
      updatePanelPosition();
      fetchNotifications();
    }
    setIsOpen(nextOpen);
  };

  const handleMarkAsRead = async (notificationId, isRead) => {
    if (isRead) return;

    try {
      await api.patch(`/notifications/${notificationId}/read`);
      setNotifications((prev) =>
        prev.map((notif) =>
          notif.id === notificationId ? { ...notif, is_read: true } : notif
        )
      );
      await fetchUnreadCount();
    } catch (err) {
      console.error('Error marking notification as read:', err.message);
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      await api.patch('/notifications/mark-all-read');
      setNotifications((prev) => prev.map((notif) => ({ ...notif, is_read: true })));
      setUnreadCount(0);
    } catch (err) {
      console.error('Error marking all notifications as read:', err.message);
    }
  };

  const handleNotificationClick = async (notif) => {
    if (!notif.is_read) {
      await handleMarkAsRead(notif.id, notif.is_read);
    }

    setIsOpen(false);

    if (notif.notification_type === 'TASK_COMMENT' && notif.reference_id) {
      navigate(`/tasks/${notif.reference_id}`);
    } else if (notif.reference_type === 'attendance_request' && notif.reference_id) {
      navigate('/approvals');
    } else if (notif.reference_type === 'birthday' && notif.reference_id) {
      navigate('/birthdays');
    } else if (notif.reference_type === 'task' && notif.reference_id) {
      navigate(`/tasks/${notif.reference_id}`);
    }
  };

  if (!isAuthenticated) {
    return null;
  }

  const formatDate = (dateString) => {
    if (!dateString) return 'Unknown';

    try {
      const date = new Date(dateString);
      const now = new Date();
      const diffMs = now - date;
      const diffMins = Math.floor(diffMs / 60000);
      const diffHours = Math.floor(diffMins / 60);
      const diffDays = Math.floor(diffHours / 24);

      if (diffMins < 1) return 'Just now';
      if (diffMins < 60) return `${diffMins}m ago`;
      if (diffHours < 24) return `${diffHours}h ago`;
      if (diffDays < 7) return `${diffDays}d ago`;

      return date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch (e) {
      return 'Unknown';
    }
  };

  const getNotificationIcon = (type) => {
    const icons = {
      BIRTHDAY: 'BD',
      ATTENDANCE_REQUEST: 'AT',
      TASK: 'TK',
      TASK_COMMENT: 'CM',
      COMMENT: 'CM',
      ATTACHMENT: 'FI',
      SYSTEM: 'SY',
    };
    return icons[type] || 'NT';
  };

  const notificationPanel = (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          ref={panelRef}
          className="notification-panel notification-panel-portal"
          style={panelStyle}
          initial={{ opacity: 0, y: -12, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -12, scale: 0.96 }}
          transition={{ duration: 0.2 }}
        >
          <div className="notification-header">
            <h3>Notifications</h3>
            {notifications.length > 0 && unreadCount > 0 && (
              <motion.button
                className="mark-all-read-btn"
                onClick={handleMarkAllAsRead}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
              >
                Mark all as read
              </motion.button>
            )}
          </div>

          <div className="notification-list">
            {loading ? (
              <div className="notification-loading">
                <div className="spinner-mini"></div>
                <p>Loading...</p>
              </div>
            ) : error ? (
              <div className="notification-error">
                <p>Failed to load notifications</p>
              </div>
            ) : notifications.length === 0 ? (
              <div className="notification-empty">
                <p>No notifications yet.</p>
              </div>
            ) : (
              notifications.map((notif) => (
                <motion.div
                  key={notif.id}
                  className={`notification-item ${notif.is_read ? 'read' : 'unread'}`}
                  onClick={() => handleNotificationClick(notif)}
                  whileHover={{ backgroundColor: 'rgba(35, 116, 225, 0.06)' }}
                  style={{ cursor: 'pointer' }}
                >
                  <div className="notification-content">
                    <div className="notification-icon">
                      {getNotificationIcon(notif.notification_type)}
                    </div>
                    <div className="notification-text">
                      <div className="notification-title">{notif.title}</div>
                      <div className="notification-message">{notif.message}</div>
                      <div className="notification-meta">
                        <span className="notification-type">
                          {notif.notification_type}
                        </span>
                        <span className="notification-time">
                          {formatDate(notif.created_at)}
                        </span>
                      </div>
                    </div>
                    {!notif.is_read && (
                      <div className="notification-unread-indicator"></div>
                    )}
                  </div>
                </motion.div>
              ))
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <div className="notification-bell-container">
      <motion.button
        ref={bellRef}
        className="notification-bell"
        onClick={handleBellClick}
        whileHover={{ scale: 1.1 }}
        whileTap={{ scale: 0.95 }}
        title="Notifications"
      >
        <Bell size={22} strokeWidth={2.2} aria-hidden="true" />
        {unreadCount > 0 && (
          <motion.span
            className="notification-badge"
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            key={unreadCount}
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </motion.span>
        )}
      </motion.button>

      {typeof document !== 'undefined'
        ? createPortal(notificationPanel, document.body)
        : notificationPanel}
    </div>
  );
};

export default NotificationBell;
