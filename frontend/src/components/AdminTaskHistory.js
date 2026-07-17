import React from 'react';
import TaskHistory from './TaskHistory';

/**
 * Admin Task History Page
 * Shows task history for all branches (last 3 months)
 */
const AdminTaskHistory = () => {
  return <TaskHistory userRole="admin" />;
};

export default AdminTaskHistory;
