import React from 'react';
import TaskHistory from './TaskHistory';

/**
 * Branch Manager Task History Page
 * Shows task history for own branch (last 3 months)
 */
const BranchManagerTaskHistory = () => {
  return <TaskHistory userRole="branch-manager" />;
};

export default BranchManagerTaskHistory;
