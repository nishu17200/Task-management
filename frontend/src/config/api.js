const LOCAL_API_RE = /^http:\/\/(?:localhost|127\.0\.0\.1):8000/i;

export const getApiOrigin = () => {
  if (process.env.REACT_APP_API_URL) {
    return process.env.REACT_APP_API_URL.replace(/\/$/, '');
  }

  if (process.env.NODE_ENV === 'development') {
    return 'http://127.0.0.1:8000';
  }

  return window.location.origin;
};

export const API_BASE_URL = `${getApiOrigin()}/api`;

export const rewriteLocalApiUrl = (url) => {
  if (typeof url !== 'string') {
    return url;
  }

  return url.replace(LOCAL_API_RE, getApiOrigin());
};
