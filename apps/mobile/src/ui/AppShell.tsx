import { Bell, BookOpenCheck, CloudOff, Home, NotebookPen, UserRound, ArrowLeft, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { goBack, navigateTo } from './navigation';
import { useServiceWorkerUpdate } from './swUpdate';
import { useTheme } from './theme';

export type NavTab = 'today' | 'card' | 'updates' | 'settings';

type AppShellProps = {
  title: string;
  subtitle?: string;
  showBack?: boolean;
  backTo?: string;
  showNav?: boolean;
  activeTab?: NavTab;
  isOffline?: boolean;
  singleColumn?: boolean;
  mainTestId?: string;
  children: ReactNode;
};

const navItems: ReadonlyArray<{
  id: NavTab;
  label: string;
  path: string;
  testId: string;
  Icon: typeof Home;
}> = [
  { id: 'today', label: 'Home', path: '/', testId: 'nav-today', Icon: Home },
  { id: 'card', label: 'Card', path: '/card', testId: 'nav-card', Icon: NotebookPen },
  { id: 'updates', label: 'Updates', path: '/announcements', testId: 'nav-updates', Icon: Bell },
  { id: 'settings', label: 'You', path: '/settings', testId: 'nav-settings', Icon: UserRound },
];

export function AppShell({
  title,
  subtitle,
  showBack = false,
  backTo = '/',
  showNav = false,
  activeTab,
  isOffline = false,
  singleColumn = false,
  mainTestId,
  children,
}: AppShellProps) {
  useTheme();
  const swUpdate = useServiceWorkerUpdate();

  return (
    <div className="app-frame">
      <a className="skip-link" href="#main-content">Skip to main content</a>

      <header className="top-bar">
        <div className="top-bar__left">
          {showBack && (
            <button
              type="button"
              className="btn btn--ghost btn--icon"
              aria-label="Go back"
              data-testid="nav-back"
              onClick={() => goBack(backTo)}
            >
              <ArrowLeft size={20} strokeWidth={1.75} aria-hidden="true" />
              <span>Back</span>
            </button>
          )}
          <div style={{ minWidth: 0 }}>
            <span className="top-bar__title">{title}</span>
            {subtitle && <span className="top-bar__subtitle">{subtitle}</span>}
          </div>
        </div>

        <div className="row-wrap">
          {isOffline && (
            <span className="badge badge--offline" data-testid="header-offline-badge">
              <CloudOff size={16} strokeWidth={1.75} aria-hidden="true" />
              <span>Offline</span>
            </span>
          )}
        </div>
      </header>

      {swUpdate.updateAvailable && (
        <div className="shell-layout" style={{ paddingInline: '16px', marginBottom: '8px' }}>
          <div className="banner banner--warning" role="status" data-testid="app-update-prompt" style={{ width: '100%' }}>
            <div className="row-between">
              <div className="stack-sm">
                <strong>New app version ready</strong>
                <p className="caption">Refresh safely to apply the latest update. Unsent drafts stay on your phone.</p>
              </div>
              <button
                type="button"
                className="btn btn--secondary"
                data-testid="app-update-apply"
                onClick={swUpdate.applyUpdate}
              >
                <RefreshCw size={20} strokeWidth={1.75} aria-hidden="true" />
                <span>Refresh</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="shell-layout">
        {showNav && (
          <aside className="side-rail" aria-label="Primary navigation" data-testid="side-rail">
            {navItems.map(({ id, label, path, testId, Icon }) => {
              const isCurrent = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  className="btn side-rail__item"
                  data-testid={`${testId}-rail`}
                  aria-current={isCurrent ? 'page' : undefined}
                  onClick={() => navigateTo(path)}
                >
                  <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
            <hr className="divider" />
            <button
              type="button"
              className="btn side-rail__item"
              data-testid="nav-syllabus-rail"
              onClick={() => navigateTo('/syllabus')}
            >
              <BookOpenCheck size={20} strokeWidth={1.75} aria-hidden="true" />
              <span>Syllabus</span>
            </button>
          </aside>
        )}

        <main
          id="main-content"
          className={showNav ? 'main-content' : 'main-content main-content--no-nav'}
          data-testid={mainTestId}
          tabIndex={-1}
        >
          {singleColumn ? <div className="single-col-shell">{children}</div> : children}
        </main>
      </div>

      {showNav && (
        <nav className="floating-tab-bar" aria-label="Primary navigation" data-testid="bottom-nav">
          {navItems.map(({ id, label, path, testId, Icon }) => {
            const isCurrent = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                className="floating-tab-bar__item"
                data-testid={testId}
                aria-current={isCurrent ? 'page' : undefined}
                onClick={() => navigateTo(path)}
              >
                <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>
      )}
    </div>
  );
}
