import React from 'react';
import TaskHistory from './TaskHistory';

/**
 * Team Lead Task History Page
 * Shows task history for own team (last 3 months)
 */
const TeamLeadTaskHistory = () => {
  return <TaskHistory userRole="team-lead" />;
};

export default TeamLeadTaskHistory;
