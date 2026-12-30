import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { AlertTriangle, ArrowLeft, Bell, CloudOff, Home, NotebookPen, RefreshCw, UserRound } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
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
  maintenanceMessage?: string | null;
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
  maintenanceMessage = null,
  singleColumn = false,
  mainTestId,
  children,
}: AppShellProps) {
  useTheme();
  const swUpdate = useServiceWorkerUpdate();

  // Keep focused form inputs visible above on-screen mobile keyboards and sticky save bars.
  useEffect(() => {
    const onFocusIn = (event: FocusEvent) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      if (target.matches('input, textarea, select')) {
        window.setTimeout(() => {
          target.scrollIntoView({ block: 'center', behavior: 'smooth' });
        }, 220);
      }
    };
    document.addEventListener('focusin', onFocusIn);
    return () => document.removeEventListener('focusin', onFocusIn);
  }, []);

  // Handle Capacitor Android hardware back button cleanly across SPA routes.
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return undefined;
    let removed = false;
    let removeHandle: { remove: () => Promise<void> } | null = null;

    const handleHardwareBack = (canGoBack: boolean) => {
      if (window.location.pathname !== '/' && window.location.pathname !== '/sign-in') {
        if (canGoBack && window.history.length > 1) {
          window.history.back();
        } else {
          navigateTo(backTo || '/', true);
        }
        return;
      }
      void CapacitorApp.exitApp().catch(() => undefined);
    };

    void CapacitorApp.addListener('backButton', ({ canGoBack }) => {
      handleHardwareBack(canGoBack);
    }).then((handle) => {
      if (removed) {
        void handle.remove();
      } else {
        removeHandle = handle;
      }
    }).catch(() => undefined);

    const onLegacyBack = (event: Event) => {
      event.preventDefault();
      handleHardwareBack(window.history.length > 1);
    };
    document.addEventListener('backbutton', onLegacyBack);

    return () => {
      removed = true;
      document.removeEventListener('backbutton', onLegacyBack);
      if (removeHandle) {
        void removeHandle.remove().catch(() => undefined);
      }
    };
  }, [backTo]);

  const trimmedMaintenance = maintenanceMessage?.trim() ?? '';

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

      {trimmedMaintenance && (
        <div className="shell-layout" style={{ paddingInline: '16px', marginBottom: '8px' }}>
          <div className="banner banner--warning" role="status" data-testid="maintenance-banner" style={{ width: '100%' }}>
            <div className="row-wrap">
              <AlertTriangle size={20} strokeWidth={1.75} aria-hidden="true" />
              <strong>Service notice</strong>
            </div>
            <p>{trimmedMaintenance}</p>
          </div>
        </div>
      )}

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
