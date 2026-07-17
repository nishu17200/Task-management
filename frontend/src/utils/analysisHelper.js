// Format duration in seconds to human-readable format
export const formatDuration = (seconds) => {
  if (!seconds || seconds === 0) return 'N/A';

  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);

  if (hours === 0) {
    return `${minutes}m`;
  } else if (minutes === 0) {
    return `${hours}h`;
  } else {
    return `${hours}h ${minutes}m`;
  }
};

// Format task status to display label
export const formatStatus = (state) => {
  const statusMap = {
    'New': '🆕 Assigned',
    'In Progress': '⚙️ In Progress',
    'Closed': '✅ Completed',
  };
  return statusMap[state] || state;
};

// Format datetime to readable string
export const formatDateTime = (dateString) => {
  if (!dateString) return 'N/A';
  const date = new Date(dateString);
  return date.toLocaleString();
};

// Format datetime for table display (compact)
export const formatDateTimeCompact = (dateString) => {
  if (!dateString) return 'N/A';
  const date = new Date(dateString);
  return date.toLocaleDateString() + ' ' + date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

// Get status badge class for styling
export const getStatusBadgeClass = (state) => {
  const classMap = {
    'New': 'assigned',
    'In Progress': 'in-progress',
    'Closed': 'completed',
  };
  return classMap[state] || 'default';
};
