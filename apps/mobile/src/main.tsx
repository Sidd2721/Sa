import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { reportMobileError } from './auth/errorReporter';
import { APP_VERSION } from './config';
import { registerServiceWorker } from './ui/swUpdate';

function readSupportCode(): string | null {
  try {
    return sessionStorage.getItem('sadhana.support-code') || null;
  } catch {
    return null;
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('error', (event) => {
    reportMobileError(event.error ?? event.message, {
      appVersion: APP_VERSION,
      supportCode: readSupportCode(),
      source: 'mobile.window.error',
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    reportMobileError(event.reason, {
      appVersion: APP_VERSION,
      supportCode: readSupportCode(),
      source: 'mobile.unhandledrejection',
    });
  });
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);

if (import.meta.env.PROD) {
  registerServiceWorker();
}
