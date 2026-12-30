import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { reportClientError } from '@sadhana/shared';
import { App } from './screens/App';

if (typeof window !== 'undefined') {
  window.addEventListener('error', (event) => {
    reportClientError(event.error ?? event.message, {
      source: 'admin-web',
      appVersion: '1.0.0',
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    reportClientError(event.reason, {
      source: 'admin-web',
      appVersion: '1.0.0',
    });
  });
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
