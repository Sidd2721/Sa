import { useCallback, useEffect, useState } from 'react';

const NAV_EVENT = 'sadhana:navigate';

export function navigateTo(path: string, replace = false): void {
  if (window.location.pathname + window.location.search === path) return;
  if (replace) {
    window.history.replaceState(null, '', path);
  } else {
    window.history.pushState(null, '', path);
  }
  window.dispatchEvent(new Event(NAV_EVENT));
}

export function goBack(fallback = '/'): void {
  if (window.history.length > 1) {
    window.history.back();
    return;
  }
  navigateTo(fallback);
}

export function useLocationPath(): { pathname: string; search: string; navigate: (path: string) => void } {
  const [locationState, setLocationState] = useState(() => ({
    pathname: window.location.pathname,
    search: window.location.search,
  }));

  useEffect(() => {
    const sync = () => {
      setLocationState({
        pathname: window.location.pathname,
        search: window.location.search,
      });
    };
    window.addEventListener('popstate', sync);
    window.addEventListener(NAV_EVENT, sync);
    return () => {
      window.removeEventListener('popstate', sync);
      window.removeEventListener(NAV_EVENT, sync);
    };
  }, []);

  const navigate = useCallback((path: string) => {
    navigateTo(path);
  }, []);

  return { ...locationState, navigate };
}
