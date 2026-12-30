import { useEffect } from 'react';

export type ResolvedTheme = 'light';
const LIGHT_THEME_COLOR = '#115E67';

export function applyTheme(): ResolvedTheme {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = 'light';
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (meta) {
      meta.content = LIGHT_THEME_COLOR;
    }
  }
  return 'light';
}

export function useTheme() {
  useEffect(() => {
    applyTheme();
  }, []);

  return {
    preference: 'light' as const,
    resolved: 'light' as const,
  };
}
