import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/index.css';
import './styles/contrast-fix.css';
import './styles/page-visibility-fixes.css';
import App from './App';
import { rewriteLocalApiUrl } from './config/api';

if (window.fetch && !window.__taskManagementFetchPatched) {
  const originalFetch = window.fetch.bind(window);
  window.fetch = (resource, init) => {
    if (typeof resource === 'string') {
      return originalFetch(rewriteLocalApiUrl(resource), init);
    }

    if (resource instanceof Request) {
      const rewrittenUrl = rewriteLocalApiUrl(resource.url);
      if (rewrittenUrl !== resource.url) {
        return originalFetch(new Request(rewrittenUrl, resource), init);
      }
    }

    if (resource instanceof URL) {
      return originalFetch(new URL(rewriteLocalApiUrl(resource.toString())), init);
    }

    return originalFetch(resource, init);
  };
  window.__taskManagementFetchPatched = true;
}

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
