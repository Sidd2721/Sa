import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

export type ThemePreference = 'light' | 'dark';

const THEME_KEY = 'sadhana.admin.theme';

function resolveInitialTheme(): ThemePreference {
  if (typeof window === 'undefined') return 'light';
  const stored = window.localStorage.getItem(THEME_KEY);
  if (stored === 'light' || stored === 'dark') return stored;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function applyThemePreference(theme: ThemePreference): void {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-theme', theme);
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<ThemePreference>(resolveInitialTheme);

  useEffect(() => {
    applyThemePreference(theme);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(THEME_KEY, theme);
    }
  }, [theme]);

  const nextTheme: ThemePreference = theme === 'dark' ? 'light' : 'dark';

  return (
    <button
      type="button"
      className="btn-ghost"
      data-testid="theme-toggle"
      aria-label={`Switch to ${nextTheme} theme`}
      aria-pressed={theme === 'dark'}
      onClick={() => setTheme(nextTheme)}
    >
      {theme === 'dark' ? (
        <Sun size={16} strokeWidth={1.75} aria-hidden="true" />
      ) : (
        <Moon size={16} strokeWidth={1.75} aria-hidden="true" />
      )}
      <span>{theme === 'dark' ? 'Light theme' : 'Dark theme'}</span>
    </button>
  );
}
