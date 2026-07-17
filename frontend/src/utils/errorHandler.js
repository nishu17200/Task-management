import toastService from '../services/toastService';

/**
 * Extract error message from API response
 * Handles various error formats and returns readable string
 */
export const getErrorMessage = (error) => {
  if (!error) return 'An error occurred';

  // If it's a string, return it
  if (typeof error === 'string') {
    return error;
  }

  // If it's an axios error with response
  if (error.response) {
    const data = error.response.data;

    // Handle detail field (most common)
    if (data.detail) {
      return typeof data.detail === 'string' ? data.detail : JSON.stringify(data.detail);
    }

    // Handle message field
    if (data.message) {
      return data.message;
    }

    // Handle validation errors (array format)
    if (Array.isArray(data)) {
      return data.map(e => e.msg || JSON.stringify(e)).join(', ');
    }

    // Return stringified response
    return JSON.stringify(data);
  }

  // If it's an error with message
  if (error.message) {
    return error.message;
  }

  return 'An unexpected error occurred';
};

/**
 * Handle API errors and show toast notification
 * Used for general error handling
 */
export const handleApiError = (error, customMessage = null) => {
  const actualError = getErrorMessage(error);
  const message = actualError || customMessage || 'An error occurred';

  // Check if it's a permission error (403)
  if (error.response?.status === 403) {
    toastService.permission(message);
  } else if (error.response?.status === 404) {
    toastService.error(message, 'Not Found');
  } else if (error.response?.status >= 500) {
    toastService.error(message, 'Server Error');
  } else if (error.response?.status >= 400) {
    toastService.error(message, 'Error');
  } else {
    toastService.error(message);
  }
};

/**
 * Handle permission denied errors specifically
 * Used after action buttons (close, resolve, etc.)
 */
export const handlePermissionError = (error) => {
  const message = getErrorMessage(error);

  if (error.response?.status === 403) {
    toastService.permission(message);
  } else {
    toastService.error(message, 'Access Denied');
  }
};

/**
 * Show success message
 */
export const showSuccess = (message, title = 'Success') => {
  toastService.success(message, title);
};

/**
 * Show error message
 */
export const showError = (message, title = 'Error') => {
  toastService.error(message, title);
};

/**
 * Show warning message
 */
export const showWarning = (message, title = 'Warning') => {
  toastService.warning(message, title);
};

/**
 * Show info message
 */
export const showInfo = (message, title = 'Info') => {
  toastService.info(message, title);
};

export default {
  getErrorMessage,
  handleApiError,
  handlePermissionError,
  showSuccess,
  showError,
  showWarning,
  showInfo,
};
