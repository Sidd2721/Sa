import { Sun } from 'lucide-react';

export type ThemePreference = 'light';

export function applyThemePreference(): void {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-theme', 'light');
}

export function ThemeToggle() {
  return (
    <span
      className="badge badge-neutral"
      data-testid="theme-toggle"
      aria-label="Peacock Dawn light theme active"
    >
      <Sun size={16} strokeWidth={1.75} aria-hidden="true" />
      Peacock Dawn
    </span>
  );
}
