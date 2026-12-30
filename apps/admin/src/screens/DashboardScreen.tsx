import { useEffect, useState } from 'react';
import {
  BarChart3,
  Bell,
  BookOpen,
  ClipboardList,
  Clock,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  X,
} from 'lucide-react';
import { CommandSearchModal } from '../ui/CommandSearchModal';
import { ThemeToggle } from '../ui/ThemeToggle';
import { useAdminWorkspaceData, type AdminSection, type ReadStatus } from '../ui/adminData';
import { CenterScoresScreen, OverviewScreen } from './OverviewAndScoresScreens';
import { DevoteeProfileScreen, DevoteesScreen } from './DevoteesScreens';
import { AccessScreen, AuditLogScreen, InactiveScreen, ScoringRulesScreen } from './GovernanceScreens';
import { ComposeScreen, SyllabusScreen, UpdatesFeedScreen } from './UpdatesAndSyllabusScreens';

type NavEntry = {
  id: AdminSection;
  href: string;
  label: string;
  testId: string;
  Icon: typeof LayoutDashboard;
};

const NAV_ITEMS: readonly NavEntry[] = [
  { id: 'overview', href: '/', label: 'Overview', testId: 'nav-overview', Icon: LayoutDashboard },
  { id: 'center-scores', href: '/center-scores', label: 'Center scores', testId: 'nav-center-scores', Icon: BarChart3 },
  { id: 'devotees', href: '/devotees', label: 'Devotees', testId: 'nav-devotees', Icon: Users },
  { id: 'inactive', href: '/inactive', label: 'Inactive', testId: 'nav-inactive', Icon: Clock },
  { id: 'access', href: '/access', label: 'Access', testId: 'nav-access', Icon: ShieldCheck },
  { id: 'scoring', href: '/scoring', label: 'Scoring rules', testId: 'nav-scoring', Icon: SlidersHorizontal },
  { id: 'audit', href: '/audit', label: 'Audit log', testId: 'nav-audit', Icon: ClipboardList },
  { id: 'updates', href: '/updates', label: 'Updates', testId: 'nav-updates', Icon: Bell },
  { id: 'compose', href: '/compose', label: 'Compose', testId: 'nav-compose', Icon: Send },
  { id: 'syllabus', href: '/syllabus', label: 'Syllabus', testId: 'nav-syllabus', Icon: BookOpen },
];

const SECTION_TITLES: Record<AdminSection, string> = {
  overview: 'Overview',
  'center-scores': 'Center scores',
  devotees: 'Devotees',
  'devotee-profile': 'Devotee profile',
  inactive: 'Inactive devotees',
  access: 'Access & invites',
  scoring: 'Scoring rules',
  audit: 'Audit log',
  updates: 'Updates',
  compose: 'Compose announcement',
  syllabus: 'Syllabus',
};

function sectionFromPath(pathname: string): AdminSection {
  if (pathname.startsWith('/center-scores')) return 'center-scores';
  if (pathname.startsWith('/devotees/') && pathname.length > '/devotees/'.length) return 'devotee-profile';
  if (pathname.startsWith('/devotees')) return 'devotees';
  if (pathname.startsWith('/inactive')) return 'inactive';
  if (pathname.startsWith('/access')) return 'access';
  if (pathname.startsWith('/scoring')) return 'scoring';
  if (pathname.startsWith('/audit')) return 'audit';
  if (pathname.startsWith('/updates')) return 'updates';
  if (pathname.startsWith('/compose')) return 'compose';
  if (pathname.startsWith('/syllabus')) return 'syllabus';
  return 'overview';
}

export function DashboardScreen({
  onSignOut,
  staffRole = 'admin',
  staffEmail = null,
}: {
  onSignOut: () => void;
  staffRole?: 'in_charge' | 'admin';
  staffEmail?: string | null;
}) {
  const workspace = useAdminWorkspaceData();
  const [section, setSection] = useState<AdminSection>(() =>
    typeof window === 'undefined' ? 'overview' : sectionFromPath(window.location.pathname),
  );
  const [selectedDevoteeId, setSelectedDevoteeId] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    const onPopState = () => {
      setSection(sectionFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen((curr) => !curr);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const navigate = (next: AdminSection, devoteeId?: string) => {
    setSection(next);
    setMobileMenuOpen(false);
    if (devoteeId) setSelectedDevoteeId(devoteeId);

    const entry = NAV_ITEMS.find((item) => item.id === next);
    const nextPath = next === 'devotee-profile' && devoteeId ? `/devotees/${devoteeId}` : (entry?.href ?? '/');
    if (typeof window !== 'undefined' && window.location.pathname !== nextPath) {
      const search = window.location.search;
      window.history.pushState(null, '', `${nextPath}${search}`);
    }
  };

  const roleLabel = staffRole === 'admin' ? 'Admin (all centers)' : 'Center in-charge';

  return (
    <div className="admin-shell" data-testid="screen-dashboard">
      <a className="skip-link" href="#admin-main-content">Skip to main content</a>

      <header className="admin-topbar">
        <div className="topbar-brand">
          <button
            type="button"
            className="menu-toggle-btn"
            data-testid="mobile-menu-toggle"
            aria-expanded={mobileMenuOpen}
            aria-controls="admin-sidebar-nav"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMobileMenuOpen((v) => !v)}
          >
            {mobileMenuOpen ? <X size={20} strokeWidth={1.75} aria-hidden="true" /> : <Menu size={20} strokeWidth={1.75} aria-hidden="true" />}
            <span>Menu</span>
          </button>
          <span className="brand-mark" aria-hidden="true">S</span>
          <div>
            <strong data-testid="topbar-page-title">{SECTION_TITLES[section]}</strong>
            <span className="muted" style={{ display: 'block' }}>
              Sadhana Staff · {roleLabel} · aal2
            </span>
          </div>
        </div>

        <div className="topbar-actions">
          <label className="row-wrap" style={{ gap: '0.4rem' }}>
            <span className="sr-only">Selected week start</span>
            <input
              type="date"
              className="topbar-week-input"
              aria-label="Selected week start (Monday)"
              data-testid="topbar-week-switch"
              value={workspace.selectedWeekStart}
              onChange={(e) => {
                if (e.target.value) workspace.setSelectedWeekStart(e.target.value as typeof workspace.selectedWeekStart);
              }}
            />
          </label>

          <button
            type="button"
            data-testid="command-search-trigger"
            aria-label="Open quick search (Ctrl+K)"
            onClick={() => setSearchOpen(true)}
          >
            <Search size={18} strokeWidth={1.75} aria-hidden="true" />
            <span>Search (Ctrl+K)</span>
          </button>

          {workspace.previewMode && (
            <label className="row-wrap" style={{ gap: '0.4rem' }}>
              <span className="badge badge-warn">TEST_ONLY Preview</span>
              <select
                aria-label="Simulate read state"
                data-testid="preview-state-select"
                value={workspace.simulatedState ?? 'ready'}
                onChange={(e) => workspace.setSimulatedState(e.target.value as ReadStatus)}
              >
                <option value="ready">State: Ready</option>
                <option value="loading">State: Loading</option>
                <option value="empty">State: Empty</option>
                <option value="error">State: Error</option>
                <option value="offline">State: Offline</option>
              </select>
            </label>
          )}

          <span className="badge badge-ok" data-testid="topbar-user-badge">
            <ShieldCheck size={14} strokeWidth={1.75} aria-hidden="true" />
            {staffEmail ?? roleLabel}
          </span>

          <ThemeToggle />
          <button type="button" data-testid="dashboard-sign-out" onClick={onSignOut}>
            <LogOut size={18} strokeWidth={1.75} aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </header>

      <aside id="admin-sidebar-nav" className="admin-sidebar" data-open={mobileMenuOpen ? 'true' : 'false'}>
        <nav aria-label="Dashboard sections">
          <ul className="nav-list">
            {NAV_ITEMS.map((item) => {
              const active = section === item.id || (section === 'devotee-profile' && item.id === 'devotees');
              const Icon = item.Icon;
              return (
                <li key={item.id}>
                  <a
                    href={item.href}
                    className="nav-item"
                    data-testid={item.testId}
                    aria-current={active ? 'page' : undefined}
                    aria-label={item.label}
                    onClick={(event) => {
                      event.preventDefault();
                      navigate(item.id);
                    }}
                  >
                    <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
                    <span className="nav-label">{item.label}</span>
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="sidebar-user-block" data-testid="sidebar-user-block">
          <div className="sidebar-user-meta">
            <strong>{staffEmail ?? roleLabel}</strong>
            <span className="muted">{roleLabel} · TOTP aal2</span>
          </div>
          <button type="button" className="btn-ghost" onClick={onSignOut} aria-label="Sign out of staff dashboard">
            <LogOut size={18} strokeWidth={1.75} aria-hidden="true" />
            <span className="sidebar-signout-label">Sign out</span>
          </button>
        </div>
      </aside>

      <main id="admin-main-content" className="admin-main" tabIndex={-1}>
        {section === 'overview' && (
          <OverviewScreen
            workspace={workspace}
            onNavigate={navigate}
            onSelectDevotee={(uid) => navigate('devotee-profile', uid)}
          />
        )}
        {section === 'center-scores' && <CenterScoresScreen workspace={workspace} />}
        {section === 'devotees' && (
          <DevoteesScreen
            workspace={workspace}
            onSelectDevotee={(uid) => navigate('devotee-profile', uid)}
          />
        )}
        {section === 'devotee-profile' && (
          <DevoteeProfileScreen
            workspace={workspace}
            userId={selectedDevoteeId}
            onBack={() => navigate('devotees')}
          />
        )}
        {section === 'inactive' && (
          <InactiveScreen
            workspace={workspace}
            onSelectDevotee={(uid) => navigate('devotee-profile', uid)}
          />
        )}
        {section === 'access' && <AccessScreen workspace={workspace} />}
        {section === 'scoring' && <ScoringRulesScreen workspace={workspace} />}
        {section === 'audit' && <AuditLogScreen workspace={workspace} />}
        {section === 'updates' && <UpdatesFeedScreen workspace={workspace} onNavigate={navigate} />}
        {section === 'compose' && <ComposeScreen workspace={workspace} />}
        {section === 'syllabus' && <SyllabusScreen workspace={workspace} />}
      </main>

      <CommandSearchModal
        open={searchOpen}
        workspace={workspace}
        onClose={() => setSearchOpen(false)}
        onNavigate={navigate}
      />
    </div>
  );
}
