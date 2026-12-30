import { useEffect, useState } from 'react';

type Listener = (waiting: ServiceWorker | null) => void;

let waitingWorker: ServiceWorker | null = null;
let initialized = false;
let reloading = false;
const listeners = new Set<Listener>();

function notify(worker: ServiceWorker | null): void {
  waitingWorker = worker;
  for (const listener of listeners) listener(worker);
}

function trackInstalling(worker: ServiceWorker | null): void {
  if (!worker) return;
  worker.addEventListener('statechange', () => {
    if (worker.state === 'installed' && navigator.serviceWorker.controller) {
      notify(worker);
    }
  });
}

export function registerServiceWorker(): void {
  if (initialized || typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  initialized = true;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return;
    reloading = true;
    window.location.reload();
  });

  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').then((registration) => {
      if (registration.waiting && navigator.serviceWorker.controller) {
        notify(registration.waiting);
      }
      if (registration.installing) {
        trackInstalling(registration.installing);
      }
      registration.addEventListener('updatefound', () => {
        trackInstalling(registration.installing);
      });
    }).catch((cause) => {
      console.warn('Service worker registration failed', cause);
    });
  });
}

export function applyServiceWorkerUpdate(): void {
  if (!waitingWorker) return;
  waitingWorker.postMessage({ type: 'SKIP_WAITING' });
  notify(null);
}

export function useServiceWorkerUpdate(): { updateAvailable: boolean; applyUpdate: () => void } {
  const [available, setAvailable] = useState(() => waitingWorker !== null);

  useEffect(() => {
    const listener: Listener = (worker) => setAvailable(worker !== null);
    listeners.add(listener);
    setAvailable(waitingWorker !== null);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  return {
    updateAvailable: available,
    applyUpdate: applyServiceWorkerUpdate,
  };
}
