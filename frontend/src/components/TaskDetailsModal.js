import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { formatDateTime, formatDuration } from '../utils/dateUtils';
import '../styles/task-details-modal.css';

const TaskDetailsModal = ({
  isOpen,
  task,
  loading,
  error,
  onClose,
  token,
  notice = 'This is a read-only view. Use the task table actions to start or complete this task.',
}) => {
  // Lock body scroll when modal is open
  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen]);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;

    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const modalContent = (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="task-details-backdrop"
          onClick={onClose}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
        >
          <motion.div
            className="task-details-modal"
            onClick={(event) => event.stopPropagation()}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            transition={{ duration: 0.3 }}
          >
            <div className="modal-header">
              <h2 className="modal-title">Task Details</h2>
              <button
                type="button"
                className="modal-close"
                onClick={onClose}
                aria-label="Close modal"
              >
                ✕
              </button>
            </div>

            {loading && (
              <div className="modal-body">
                <div className="loading-spinner">Loading task details...</div>
              </div>
            )}

            {error && !loading && (
              <div className="modal-body">
                <div className="error-message">❌ {error}</div>
              </div>
            )}

            {!loading && !error && task && (
              <div className="modal-body">
                {/* Task Title */}
                <div className="detail-row">
                  <div className="detail-col full-width">
                    <label>Title</label>
                    <p className="detail-value task-title">{task.title || '-'}</p>
                  </div>
                </div>

                {/* Description */}
                <div className="detail-row">
                  <div className="detail-col full-width">
                    <label>Description</label>
                    <p className="detail-value">{task.description || '-'}</p>
                  </div>
                </div>

                {/* Task Type */}
                <div className="detail-row">
                  <div className="detail-col">
                    <label>Task Type</label>
                    <p className="detail-value">{task.task_type || '-'}</p>
                  </div>
                  <div className="detail-col">
                    <label>Task Date</label>
                    <p className="detail-value">{task.task_date || '-'}</p>
                  </div>
                </div>

                {/* Branch & Team */}
                <div className="detail-row">
                  <div className="detail-col">
                    <label>Branch</label>
                    <p className="detail-value">{task.branch_name || '-'}</p>
                  </div>
                  <div className="detail-col">
                    <label>Team</label>
                    <p className="detail-value">{task.team_name || '-'}</p>
                  </div>
                </div>

                {/* Assignment */}
                <div className="detail-row">
                  <div className="detail-col">
                    <label>Assigned To</label>
                    <p className="detail-value">{task.assigned_employee_name || 'Unassigned'}</p>
                  </div>
                  <div className="detail-col">
                    <label>Assigned By</label>
                    <p className="detail-value">{task.assigned_by_name || '-'}</p>
                  </div>
                </div>

                {/* Status */}
                <div className="detail-row">
                  <div className="detail-col">
                    <label>Status</label>
                    <span className={`status-badge status-${task.status?.toLowerCase().replace(/\s+/g, '-')}`}>
                      {task.status || '-'}
                    </span>
                  </div>
                </div>

                {/* Timing */}
                <div className="detail-row">
                  <div className="detail-col">
                    <label>Start Time</label>
                    <p className="detail-value">{task.start_time ? formatDateTime(task.start_time) : '-'}</p>
                  </div>
                  <div className="detail-col">
                    <label>End Time</label>
                    <p className="detail-value">{task.end_time ? formatDateTime(task.end_time) : '-'}</p>
                  </div>
                </div>

                {/* Time Taken */}
                <div className="detail-row">
                  <div className="detail-col">
                    <label>Actual Time Taken</label>
                    <p className="detail-value">{formatDuration(task.actual_time_taken_seconds) || '-'}</p>
                  </div>
                </div>

                {task.completion_remark && (
                  <div className="detail-row">
                    <div className="detail-col full-width">
                      <label>Employee Completion Remark</label>
                      <p className="detail-value completion-remark-value">{task.completion_remark}</p>
                    </div>
                  </div>
                )}

                {/* Created At */}
                <div className="detail-row">
                  <div className="detail-col">
                    <label>Created At</label>
                    <p className="detail-value">{task.created_at ? formatDateTime(task.created_at) : '-'}</p>
                  </div>
                </div>

                {/* Read-Only Notice */}
                <div className="info-banner">
                  {notice}
                </div>
              </div>
            )}

            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onClose}
              >
                Close
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return createPortal(modalContent, document.body);
};

export default TaskDetailsModal;
