/**
 * Date/Timezone Utilities for Task Management System
 *
 * Handles timezone conversion from UTC (received from API) to IST (Asia/Kolkata)
 * All timestamps from the API are in UTC format
 * All timestamps displayed to users are in IST (India Standard Time: UTC+5:30)
 */

/**
 * Format a UTC timestamp to IST (Asia/Kolkata) datetime string
 * This is the PRIMARY formatter used everywhere in the application
 *
 * @param {string|Date} value - ISO-8601 UTC timestamp or Date object
 * @returns {string} Formatted date/time string in IST
 *
 * @example
 * formatDateTime('2026-07-01T10:27:35Z')
 * // Returns: "01 Jul 2026, 03:57:35 PM" (IST: UTC+5:30)
 *
 * @example
 * formatDateTime('2026-07-01T10:27:35+00:00')
 * // Returns: "01 Jul 2026, 03:57:35 PM" (handles +00:00 format)
 */
export function formatDateTime(value) {
  if (!value) return "N/A";

  let dateString = value;

  // If backend sends UTC without timezone indicator, force it to UTC by adding Z
  if (typeof value === "string" && !value.endsWith("Z") && !value.includes("+")) {
    dateString = value + "Z";
  }

  // Parse the timestamp
  const date = new Date(dateString);

  // Validate date
  if (isNaN(date.getTime())) {
    console.warn('Invalid date:', value);
    return "N/A";
  }

  // Convert to IST (Asia/Kolkata) timezone
  return date.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
}

/**
 * Format timestamp as date only (no time) in IST
 *
 * @param {string|Date} value - ISO-8601 UTC timestamp or Date object
 * @returns {string} Formatted date string in IST
 *
 * @example
 * formatDate('2026-07-01T10:27:35Z')
 * // Returns: "01 Jul 2026"
 */
export function formatDate(value) {
  if (!value) return "N/A";

  let dateString = value;

  if (typeof value === "string" && !value.endsWith("Z") && !value.includes("+")) {
    dateString = value + "Z";
  }

  const date = new Date(dateString);

  if (isNaN(date.getTime())) {
    console.warn('Invalid date:', value);
    return "N/A";
  }

  return date.toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/**
 * Format timestamp as time only (no date) in IST
 *
 * @param {string|Date} value - ISO-8601 UTC timestamp or Date object
 * @returns {string} Formatted time string in IST
 *
 * @example
 * formatTime('2026-07-01T10:27:35Z')
 * // Returns: "03:57:35 PM"
 */
export function formatTime(value) {
  if (!value) return "N/A";

  let dateString = value;

  if (typeof value === "string" && !value.endsWith("Z") && !value.includes("+")) {
    dateString = value + "Z";
  }

  const date = new Date(dateString);

  if (isNaN(date.getTime())) {
    console.warn('Invalid date:', value);
    return "N/A";
  }

  return date.toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
}

/**
 * Format timestamp for table display (date only, short format) in IST
 *
 * @param {string|Date} value - ISO-8601 UTC timestamp or Date object
 * @returns {string} Formatted date string for tables in IST
 *
 * @example
 * formatTableDate('2026-07-01T10:27:35Z')
 * // Returns: "01 Jul 2026"
 */
export function formatTableDate(value) {
  return formatDate(value);
}

/**
 * Legacy function for backward compatibility
 * Use formatDateTime instead
 *
 * @deprecated Use formatDateTime instead
 */
export function formatUTCToLocal(value, format = 'full') {
  if (!value) return '-';

  let dateString = value;

  if (typeof value === "string" && !value.endsWith("Z") && !value.includes("+")) {
    dateString = value + "Z";
  }

  const date = new Date(dateString);

  if (isNaN(date.getTime())) {
    console.warn('Invalid date:', value);
    return '-';
  }

  switch (format) {
    case 'full':
      return date.toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: true,
      });

    case 'short':
      return date.toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      });

    case 'date':
      return date.toLocaleDateString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        year: "numeric",
      });

    case 'time':
      return date.toLocaleTimeString("en-IN", {
        timeZone: "Asia/Kolkata",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: true,
      });

    default:
      return date.toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
      });
  }
}

/**
 * Parse ISO-8601 UTC timestamp string
 *
 * @param {string} isoString - ISO-8601 formatted timestamp
 * @returns {Date} JavaScript Date object
 */
export function parseUTC(isoString) {
  if (!isoString) return null;
  return new Date(isoString);
}

/**
 * Get relative time string (e.g., "2 hours ago")
 *
 * @param {string|Date} value - ISO-8601 UTC timestamp or Date object
 * @returns {string} Relative time string
 */
export function getRelativeTime(value) {
  if (!value) return 'N/A';

  const date = parseUTC(value);
  if (!date || isNaN(date.getTime())) return 'N/A';

  const now = new Date();
  const seconds = Math.floor((now - date) / 1000);

  if (seconds < 60) {
    return 'just now';
  }

  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) {
    return `${minutes} minute${minutes > 1 ? 's' : ''} ago`;
  }

  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours} hour${hours > 1 ? 's' : ''} ago`;
  }

  const days = Math.floor(hours / 24);
  if (days < 7) {
    return `${days} day${days > 1 ? 's' : ''} ago`;
  }

  return formatDate(value);
}

/**
 * Get user's timezone offset in hours
 *
 * @returns {number} Timezone offset in hours (e.g., 5.5 for IST)
 */
export function getTimezoneOffset() {
  const now = new Date();
  return -now.getTimezoneOffset() / 60;
}

/**
 * Get user's timezone name
 *
 * @returns {string} Timezone identifier
 */
export function getTimezoneID() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch (e) {
    return 'Asia/Kolkata';
  }
}

/**
 * Check if timestamp is in the past
 *
 * @param {string|Date} value - ISO-8601 UTC timestamp or Date object
 * @returns {boolean} True if timestamp is in the past
 */
export function isInPast(value) {
  const date = parseUTC(value);
  if (!date) return false;
  return date < new Date();
}

/**
 * Check if timestamp is today (in IST)
 *
 * @param {string|Date} value - ISO-8601 UTC timestamp or Date object
 * @returns {boolean} True if timestamp is from today in IST
 */
export function isToday(value) {
  const date = parseUTC(value);
  if (!date) return false;

  // Get today's date in IST
  const formatter = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });

  const todayParts = formatter.formatToParts(new Date());
  const todayYear = todayParts.find(p => p.type === 'year').value;
  const todayMonth = todayParts.find(p => p.type === 'month').value;
  const todayDay = todayParts.find(p => p.type === 'day').value;

  const dateParts = formatter.formatToParts(date);
  const dateYear = dateParts.find(p => p.type === 'year').value;
  const dateMonth = dateParts.find(p => p.type === 'month').value;
  const dateDay = dateParts.find(p => p.type === 'day').value;

  return todayYear === dateYear && todayMonth === dateMonth && todayDay === dateDay;
}

/**
 * Format timestamp for display in tables (shorter format)
 *
 * @param {string|Date} value - ISO-8601 UTC timestamp or Date object
 * @returns {string} Short formatted date
 */
export function formatTableDateTime(value) {
  return formatDate(value);
}

/**
 * Format duration in seconds to human-readable time format
 *
 * @param {number|null|undefined} seconds - Duration in seconds
 * @returns {string} Formatted duration (e.g., "1h 20m", "45m", "0m")
 *
 * @example
 * formatDuration(3600) => "1h"
 * formatDuration(5400) => "1h 30m"
 * formatDuration(900) => "15m"
 * formatDuration(null) => "0m"
 */
export function formatDuration(seconds) {
  // Handle null, undefined, or invalid values
  if (!seconds || seconds < 0 || isNaN(seconds)) {
    return '0m';
  }

  const totalSeconds = Math.floor(seconds);

  // Calculate time units
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);

  // Build formatted string
  const parts = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}m`);

  // If all are zero, return "0m"
  return parts.length > 0 ? parts.join(' ') : '0m';
}

/**
 * Calculate total time in seconds from created_at to closed_at
 *
 * @param {string|Date} createdAt - ISO-8601 UTC timestamp
 * @param {string|Date} closedAt - ISO-8601 UTC timestamp
 * @returns {number} Total seconds, or null if either date is missing/invalid
 */
export function calculateTotalTime(createdAt, closedAt) {
  if (!createdAt || !closedAt) return null;

  const created = parseUTC(createdAt);
  const closed = parseUTC(closedAt);

  if (!created || !closed || isNaN(created.getTime()) || isNaN(closed.getTime())) {
    return null;
  }

  const diffMs = closed - created;
  return diffMs > 0 ? Math.floor(diffMs / 1000) : 0;
}

/**
 * Export all public functions
 */
export default {
  formatDateTime,
  formatDate,
  formatTime,
  formatTableDate,
  formatUTCToLocal,
  parseUTC,
  getRelativeTime,
  getTimezoneOffset,
  getTimezoneID,
  isInPast,
  isToday,
  formatTableDateTime,
  formatDuration,
  calculateTotalTime,
};
