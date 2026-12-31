import { useEffect, useMemo, useState } from 'react';
import { addDays, centerAverage, filledCount, toCsv, type DateString } from '@sadhana/shared';
import { ArrowRight, Bell, CheckCircle2, Clock, Download, RefreshCw, Send, Users } from 'lucide-react';
import { BlockedBanner } from '../ui/BlockedBanner';
import { ScoreChart } from '../ui/ScoreChart';
import { StatePanel, WriteStateBanner } from '../ui/StatePanel';
import {
  fetchStaffDashboardOverviewRpc,
  formatDashboardDateTime,
  refreshCenterStatsRpc,
  useAdminWriteAction,
  useOnlineStatus,
  type AdminSection,
  type AdminWorkspaceData,
  type StaffDashboardOverview,
} from '../ui/adminData';

function ProgressRing({ value, label }: { value: number | null; label: string }) {
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const pct = value === null ? 0 : Math.max(0, Math.min(100, value));
  const offset = circumference - (pct / 100) * circumference;

  return (
    <div className="progress-ring-wrap" aria-label={label}>
      <svg width="88" height="88" viewBox="0 0 88 88" aria-hidden="true">
        <circle cx="44" cy="44" r={radius} fill="none" stroke="var(--chart-track-ring)" strokeWidth="8" />
        <circle
          cx="44"
          cy="44"
          r={radius}
          fill="none"
          stroke={value === null ? 'var(--danger)' : 'var(--chart-teal)'}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform="rotate(-90 44 44)"
        />
      </svg>
      <span className="progress-ring-label">{value === null ? '—' : `${Math.round(pct)}%`}</span>
    </div>
  );
}

export function OverviewScreen({
  workspace,
  onNavigate,
  onSelectDevotee,
}: {
  workspace: AdminWorkspaceData;
  onNavigate: (section: AdminSection) => void;
  onSelectDevotee?: (userId: string) => void;
}) {
  const { readStatus, readError, lockedReason, retry, summary, dataset, previewMode } = workspace;
  const online = useOnlineStatus();
  const [copiedFollowUp, setCopiedFollowUp] = useState(false);
  const [centerFilter, setCenterFilter] = useState('all');
  const [centerOverview, setCenterOverview] = useState<StaffDashboardOverview | null>(null);

  useEffect(() => {
    if (previewMode || !online || centerFilter === 'all') {
      setCenterOverview(null);
      return undefined;
    }
    let active = true;
    void fetchStaffDashboardOverviewRpc(workspace.selectedWeekStart, centerFilter)
      .then((res) => {
        if (active) setCenterOverview(res);
      })
      .catch(() => {
        if (active) setCenterOverview(null);
      });
    return () => { active = false; };
  }, [previewMode, online, workspace.selectedWeekStart, centerFilter]);

  const overview = centerOverview ?? dataset.overview;
  const filled = overview?.filledCount ?? 0;
  const total = overview?.totalCount ?? 0;
  const notFilledCount = overview?.notFilledCount ?? Math.max(0, total - filled);
  const inactiveCount = overview?.inactiveCount ?? 0;
  const pendingCount = overview?.pendingCount ?? summary.data?.pending ?? 0;
  const avg = overview?.centerAverage.averagePercentage ?? null;
  const eligibleAvgCount = overview?.centerAverage.eligibleCount ?? 0;
  const minMembersRequired = overview?.centerAverage.minMembersRequired ?? 5;
  const updatedAtLabel = formatDashboardDateTime(overview?.updatedAt);
  const weekPct = total > 0 ? Math.round((filled / total) * 100) : null;
  const followUp = overview?.followUp ?? [];
  const participation14d = overview?.participation14d ?? [];
  const weakestPractice = overview?.weakestPractice ?? null;

  return (
    <section className="stack" aria-labelledby="overview-heading" data-testid="section-overview">
      <div className="page-header">
        <div>
          <h1 id="overview-heading">Today</h1>
          <p className="muted" data-testid="overview-updated-at">
            Week starting {workspace.selectedWeekStart} · Updated {updatedAtLabel}
          </p>
        </div>
        <div className="row-wrap">
          {dataset.centers.length > 1 && (
            <label className="row-wrap" style={{ gap: '0.4rem' }}>
              <span className="sr-only">Filter center overview</span>
              <select
                aria-label="Center scope"
                data-testid="overview-center-filter"
                value={centerFilter}
                onChange={(e) => setCenterFilter(e.target.value)}
              >
                <option value="all">All centers</option>
                {dataset.centers.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </label>
          )}
          <button type="button" className="btn-primary" data-testid="overview-new-announcement" onClick={() => onNavigate('compose')}>
            <Send size={18} strokeWidth={1.75} aria-hidden="true" />
            Compose update
          </button>
          <button type="button" data-testid="overview-view-devotees" onClick={() => onNavigate('devotees')}>
            <Users size={18} strokeWidth={1.75} aria-hidden="true" />
            Manage devotees
          </button>
        </div>
      </div>

      {dataset.runtimeConfig.maintenanceMessage && (
        <aside className="banner banner-warn" data-testid="overview-maintenance-banner" role="status">
          <strong>Maintenance notice active</strong>
          <p style={{ margin: 0 }}>{dataset.runtimeConfig.maintenanceMessage}</p>
        </aside>
      )}

      <BlockedBanner area="scoring" />

      <StatePanel
        status={readStatus}
        error={readError}
        lockedReason={lockedReason}
        retry={retry}
        emptyTitle="Dashboard summary unavailable"
        emptyMessage="No center or devotee summary data has been loaded yet."
      >
        <div className="grid">
          <article className="card card--hero" data-testid="overview-card-active">
            <div className="tile-hero-layout">
              <div className="tile-hero-row">
                <div>
                  <span className="badge badge-kumkum">Week of {workspace.selectedWeekStart}</span>
                  <h2 style={{ marginTop: '0.5rem' }} data-testid="filled-count">Filled {filled} of {total}</h2>
                  <p className="stat-meta">{notFilledCount} not filled · {inactiveCount} inactive 7+ days · {pendingCount} pending approval</p>
                </div>
                <ProgressRing value={weekPct} label={`Filled ${filled} of ${total}`} />
              </div>
              <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                <span className="stat-meta">Updated {updatedAtLabel}</span>
                <button
                  type="button"
                  className="button button--gold"
                  data-testid="overview-hero-devotees"
                  onClick={() => onNavigate('devotees')}
                >
                  View devotees
                  <ArrowRight size={18} strokeWidth={1.75} aria-hidden="true" />
                </button>
              </div>
            </div>
          </article>

          <article className="card card--span2 stack" aria-label="14-day participation" data-testid="participation-14d-section">
            <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
              <div>
                <h2 style={{ margin: 0 }}>14-day participation</h2>
                <p className="muted" style={{ margin: 0 }}>
                  Center average: {avg === null ? `Needs ${minMembersRequired} members` : `${avg}%`} ({eligibleAvgCount} eligible)
                </p>
              </div>
              <span className="badge badge-warn">
                <Clock size={14} strokeWidth={1.75} aria-hidden="true" />
                Being confirmed
              </span>
            </div>
            {participation14d.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>Participation trend will appear once cards are saved.</p>
            ) : (
              <div className="chart-box" role="list" aria-label="Daily participation over last 14 days">
                {participation14d.map((day) => {
                  const pct = day.totalCount > 0 ? Math.min(100, Math.round((day.filledCount / day.totalCount) * 100)) : 0;
                  return (
                    <div className="chart-row" role="listitem" key={day.date}>
                      <span className="mono">{day.date.slice(5)}</span>
                      <div className="chart-track" aria-hidden="true">
                        <div className="chart-fill chart-fill--teal" style={{ width: `${pct}%`, opacity: day.totalCount === 0 ? 0.15 : 1 }} />
                      </div>
                      <span className="mono">{day.filledCount}/{day.totalCount}</span>
                    </div>
                  );
                })}
              </div>
            )}
            <div className="row-wrap">
              <button type="button" onClick={() => onNavigate('center-scores')}>Open center averages</button>
            </div>
          </article>

          <article className="card stack" aria-label="Weakest practice" data-testid="weakest-practice-card">
            <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
              <span className="badge badge-warn">Needs attention</span>
            </div>
            {weakestPractice ? (
              <>
                <p className="display-num" style={{ margin: 0 }}>{weakestPractice.averagePct}%</p>
                <strong>{weakestPractice.label}</strong>
                <p className="muted" style={{ margin: 0 }}>Lowest weekly average across {weakestPractice.devoteeCount} members</p>
              </>
            ) : (
              <>
                <p className="display-num" style={{ margin: 0 }}>—</p>
                <p className="muted" style={{ margin: 0 }}>Needs at least 5 eligible members this week to compare practices.</p>
              </>
            )}
          </article>

          <article className="card stack" aria-label="Inactive devotees" data-testid="inactive-section">
            <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
              <span className="badge badge-neutral">
                <Clock size={14} strokeWidth={1.75} aria-hidden="true" />
                Inactive 7+ days
              </span>
            </div>
            <p className="display-num" style={{ margin: 0 }}>{inactiveCount}</p>
            <p className="muted" style={{ margin: 0 }}>Private outreach list · {notFilledCount} not filled this week</p>
            <button type="button" onClick={() => onNavigate('inactive')}>Open inactive list</button>
          </article>

          <article className="card card--accent stack" data-testid="overview-card-centers">
            <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
              <span className="badge badge-warn">Approvals &amp; centers</span>
            </div>
            <p className="display-num" style={{ margin: 0 }}>{pendingCount}</p>
            <p className="muted" style={{ margin: 0 }}>
              Pending approvals · {summary.data?.centers ?? dataset.centers.length} centers · {dataset.batches.length} batches
            </p>
            <button type="button" onClick={() => onNavigate('access')}>Manage accounts</button>
          </article>

          <article className="card card--wide card--sky stack">
            <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
              <span className="badge badge-neutral">
                <Bell size={14} strokeWidth={1.75} aria-hidden="true" />
                Updates
              </span>
              <span className="muted">{dataset.announcements.filter((a) => !a.deletedAt).length} active</span>
            </div>
            <h2 style={{ margin: 0 }}>Send an update</h2>
            <p className="muted" style={{ margin: 0 }}>
              {dataset.announcements[0] && !dataset.announcements[0].deletedAt
                ? `Latest: ${dataset.announcements[0].title} (${dataset.announcements[0].audienceLabel})`
                : 'Publish a center, batch, or organization announcement.'}
            </p>
            <div className="row-wrap">
              <button type="button" className="btn-primary" onClick={() => onNavigate('compose')}>Send an update</button>
              <button type="button" onClick={() => onNavigate('updates')}>Updates feed</button>
            </div>
          </article>

          <article className="card card--full stack" data-testid="who-filled-today-section">
            <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
              <div>
                <h2 style={{ margin: 0 }}>Follow up ({followUp.length})</h2>
                <p className="muted" style={{ margin: 0 }}>
                  Not filled this week, inactive 7+ days, or waiting for approval ({workspace.today})
                </p>
              </div>
              <div className="row-wrap">
                <button
                  type="button"
                  data-testid="copy-followup-btn"
                  disabled={followUp.length === 0}
                  onClick={() => {
                    const lines = followUp.map((r) => `${r.displayName} (${r.centerName} · ${r.batchName}) — ${r.reason}`);
                    void navigator.clipboard?.writeText(lines.join('\n'));
                    setCopiedFollowUp(true);
                  }}
                >
                  {copiedFollowUp ? 'Copied' : 'Copy list'}
                </button>
                <button type="button" onClick={() => onNavigate('devotees')}>View all devotees</button>
              </div>
            </div>

            {followUp.length === 0 ? (
              <p className="muted" style={{ margin: 0 }} data-testid="follow-up-empty">Everyone in scope is active and up to date.</p>
            ) : (
              <ul className="stack" style={{ listStyle: 'none', padding: 0, margin: 0 }} data-testid="follow-up-list">
                {followUp.map((row) => (
                  <li key={row.userId} className="card-subtle row-wrap" style={{ justifyContent: 'space-between' }}>
                    <div>
                      <strong>{row.displayName}</strong>
                      <span className="muted"> · {row.centerName} · {row.batchName}</span>
                      <div className="row-wrap" style={{ marginTop: '4px' }}>
                        <span className="badge badge-warn">{row.reason}</span>
                        {row.lastEntryDate && <span className="muted mono">Last card: {row.lastEntryDate}</span>}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => (onSelectDevotee ? onSelectDevotee(row.userId) : onNavigate('devotees'))}
                    >
                      Profile
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </article>
        </div>
      </StatePanel>
    </section>
  );
}

export function CenterScoresScreen({
  workspace,
  staffRole = 'admin',
}: {
  workspace: AdminWorkspaceData;
  staffRole?: 'in_charge' | 'admin';
}) {
  const { readStatus, readError, lockedReason, retry, dataset, selectedWeekStart, setSelectedWeekStart, previewMode, mutateDataset } = workspace;
  const online = useOnlineStatus();
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  const exportHook = useAdminWriteAction<{ csv: string }>(previewMode, online, ({ csv }) => {
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `sadhana-center-scores-${selectedWeekStart}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    setExportMessage(`Exported center scores CSV for week ${selectedWeekStart}.`);
  }, async ({ csv }) => {
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `sadhana-center-scores-${selectedWeekStart}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    setExportMessage(`Exported center scores CSV for week ${selectedWeekStart}.`);
    return true;
  });

  const refreshStatsHook = useAdminWriteAction<void>(
    previewMode,
    online,
    () => {
      setExportMessage(`Preview center stats refreshed for week ${selectedWeekStart}.`);
    },
    async () => {
      const updated = await refreshCenterStatsRpc(selectedWeekStart);
      mutateDataset((curr) => ({ ...curr, centerStats: updated }));
      setExportMessage(`Center scores recomputed for week ${selectedWeekStart}.`);
      return true;
    },
  );

  const centerSummaries = useMemo(() => {
    const statsByCenter = new Map(dataset.centerStats.map((s) => [s.centerId, s]));
    return dataset.centers.map((center) => {
      const members = dataset.devotees.filter((d) => d.centerId === center.id && d.status === 'active');
      const eligible = members.filter((d) => !d.excludedFromAverages);
      const localAvg = centerAverage(members);
      const localFilled = filledCount(members, selectedWeekStart);
      const serverStat = statsByCenter.get(center.id);

      const eligibleCount = serverStat ? serverStat.eligibleCount : eligible.length;
      const filled = serverStat ? serverStat.filledCount : localFilled.filled;
      const total = Math.max(localFilled.total, members.length, filled);
      const average = serverStat ? serverStat.averagePercentage : localAvg;

      return {
        center,
        eligibleCount,
        average,
        filled,
        total,
        computedAt: serverStat?.computedAt ?? null,
        note: eligibleCount < 5
          ? 'Hidden below 5 eligible devotees'
          : average === null
            ? 'Scores being confirmed'
            : 'Computed from saved cards',
      };
    });
  }, [dataset.centers, dataset.centerStats, dataset.devotees, selectedWeekStart]);

  const weekEnd = useMemo(() => addDays(selectedWeekStart, 6), [selectedWeekStart]);

  const handleExport = () => {
    const csv = toCsv(
      centerSummaries.map((row) => ({
        Center: row.center.name,
        WeekStart: selectedWeekStart,
        Eligible: row.eligibleCount,
        Average: row.average === null ? '—' : `${row.average}%`,
        Filled: `Filled ${row.filled} of ${row.total}`,
      })),
      ['Center', 'WeekStart', 'Eligible', 'Average', 'Filled'],
    );
    void exportHook.run({ csv });
  };

  return (
    <section className="stack" aria-labelledby="center-scores-heading" data-testid="screen-center-scores">
      <div className="page-header">
        <div>
          <h1 id="center-scores-heading">Center averages</h1>
          <p className="muted">Week {selectedWeekStart} to {weekEnd} (Monday–Sunday). Sahadev and Sahadev Working are excluded from averages.</p>
        </div>
        <div className="row-wrap">
          <label className="field">
            Week start (Monday)
            <input
              type="date"
              data-testid="center-scores-week"
              value={selectedWeekStart}
              onChange={(event) => {
                if (event.target.value) setSelectedWeekStart(event.target.value as DateString);
              }}
            />
          </label>
          {staffRole === 'admin' && (
            <button
              type="button"
              className="btn-primary"
              data-testid="center-scores-refresh"
              disabled={refreshStatsHook.state === 'saving'}
              onClick={() => void refreshStatsHook.run()}
            >
              <RefreshCw size={18} strokeWidth={1.75} aria-hidden="true" />
              {refreshStatsHook.state === 'saving' ? 'Refreshing…' : 'Refresh center scores'}
            </button>
          )}
          <button type="button" data-testid="center-scores-export" onClick={handleExport} disabled={centerSummaries.length === 0 || exportHook.state === 'saving'}>
            <Download size={18} strokeWidth={1.75} aria-hidden="true" />
            Export CSV
          </button>
        </div>
      </div>

      <BlockedBanner area="scoring" testId="center-scores-blocked" />
      <WriteStateBanner state={refreshStatsHook.state} error={refreshStatsHook.error} testIdPrefix="center-scores-refresh-write" />
      <WriteStateBanner state={exportHook.state} error={exportHook.error} testIdPrefix="center-scores-write" />
      {exportMessage && <p className="muted" role="status">{exportMessage}</p>}

      <StatePanel
        status={readStatus}
        error={readError}
        lockedReason={lockedReason}
        retry={retry}
        emptyTitle="No center score rows"
        emptyMessage="No center score records have been recorded for this week yet."
      >
        <div className="grid-cards">
          {centerSummaries.map((row) => (
            <article className="card" key={row.center.id} data-testid={`center-card-${row.center.id}`}>
              <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                <h2>{row.center.name}</h2>
                <span className="badge badge-warn">
                <Clock size={14} strokeWidth={1.75} aria-hidden="true" />
                Being confirmed
              </span>
              </div>
              <p className="stat-value">{row.average === null ? '—' : `${row.average}%`}</p>
              <p className="stat-meta" data-testid={`center-filled-${row.center.id}`}>
                Filled {row.filled} of {row.total} · {row.eligibleCount} eligible
              </p>
              <p className="muted">
                {row.note}
                {row.computedAt ? ` · Updated ${formatDashboardDateTime(row.computedAt)}` : ''}
              </p>
            </article>
          ))}
        </div>

        <ScoreChart
          title="Center average comparison"
          testId="center-scores-chart"
          items={centerSummaries.map((row) => ({
            label: row.center.name,
            value: row.average,
            meta: `Filled ${row.filled} of ${row.total}`,
            tone: 'teal',
          }))}
        />

        <div className="card stack">
          <div className="table-wrap desktop-only-table">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Center</th>
                  <th>Eligible</th>
                  <th>Average</th>
                  <th>Weekly participation</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {centerSummaries.map((row) => (
                  <tr key={row.center.id}>
                    <td>{row.center.name}</td>
                    <td>{row.eligibleCount}</td>
                    <td className="mono">{row.average === null ? '—' : `${row.average}%`}</td>
                    <td>Filled {row.filled} of {row.total}</td>
                    <td><span className="badge badge-neutral">Active</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mobile-list">
            {centerSummaries.map((row) => (
              <article className="card-subtle stack" key={row.center.id}>
                <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                  <strong>{row.center.name}</strong>
                  <span className="badge badge-neutral">Active</span>
                </div>
                <p className="muted" style={{ margin: 0 }}>
                  Average: {row.average === null ? '—' : `${row.average}%`} · Filled {row.filled} of {row.total} · {row.eligibleCount} eligible
                </p>
              </article>
            ))}
          </div>
        </div>
      </StatePanel>
    </section>
  );
}
