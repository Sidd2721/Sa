import { useMemo, useState } from 'react';
import { addDays, centerAverage, filledCount, toCsv, type DateString } from '@sadhana/shared';
import { ArrowRight, Bell, CheckCircle2, Clock, Download, Send, Users } from 'lucide-react';
import { BlockedBanner } from '../ui/BlockedBanner';
import { ScoreChart } from '../ui/ScoreChart';
import { StatePanel, WriteStateBanner } from '../ui/StatePanel';
import { useAdminWriteAction, useOnlineStatus, type AdminSection, type AdminWorkspaceData } from '../ui/adminData';

function ProgressRing({ value, label }: { value: number | null; label: string }) {
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const pct = value === null ? 0 : Math.max(0, Math.min(100, value));
  const offset = circumference - (pct / 100) * circumference;

  return (
    <div className="progress-ring-wrap" aria-label={label}>
      <svg width="88" height="88" viewBox="0 0 88 88" aria-hidden="true">
        <circle cx="44" cy="44" r={radius} fill="none" stroke="rgba(17, 94, 103, 0.16)" strokeWidth="8" />
        <circle
          cx="44"
          cy="44"
          r={radius}
          fill="none"
          stroke={value === null ? '#B3362B' : '#DEC276'}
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
  const { readStatus, readError, lockedReason, retry, summary, centerScore, inactive, dataset } = workspace;

  const activeCount = summary.data?.active ?? dataset.devotees.filter((d) => d.status === 'active').length;
  const pendingCount = summary.data?.pending ?? dataset.devotees.filter((d) => d.status === 'pending').length;
  const filled = centerScore.data?.filled ?? 0;
  const total = centerScore.data?.total ?? 0;
  const avg = centerScore.data?.average ?? null;
  const inactiveCount = inactive.data?.length ?? 0;

  const filledTodayCount = useMemo(
    () => dataset.devotees.filter((d) => d.filledDates.includes(workspace.today)).length,
    [dataset.devotees, workspace.today],
  );
  const totalForRing = total > 0 ? total : activeCount;
  const todayPct = totalForRing > 0 ? Math.round((filledTodayCount / totalForRing) * 100) : null;

  const dimensionAverages = useMemo(() => {
    const keys = ['soul', 'body', 'seva', 'reading', 'hearing'] as const;
    const labels: Record<(typeof keys)[number], string> = {
      soul: 'Soul',
      body: 'Body',
      seva: 'Seva',
      reading: 'Reading',
      hearing: 'Hearing',
    };
    const tones: Record<(typeof keys)[number], 'gold' | 'sky' | 'leaf' | 'teal'> = {
      soul: 'gold',
      body: 'sky',
      seva: 'leaf',
      reading: 'gold',
      hearing: 'teal',
    };

    const allCards = Object.values(dataset.cardsByUser).flat();
    return keys.map((key) => {
      const nums = allCards
        .map((c) => c.dimensions[key])
        .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
      const val = nums.length > 0 ? Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 10) / 10 : null;
      return {
        label: labels[key],
        value: val,
        tone: tones[key],
      };
    });
  }, [dataset.cardsByUser]);

  const previewDevotees = dataset.devotees.slice(0, 8);

  return (
    <section className="stack" aria-labelledby="overview-heading" data-testid="section-overview">
      <div className="page-header">
        <div>
          <h1 id="overview-heading">Overview</h1>
          <p className="muted">Week starting {workspace.selectedWeekStart} (IST Asia/Kolkata).</p>
        </div>
        <div className="row-wrap">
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

      <BlockedBanner area="scoring" />

      <StatePanel
        status={readStatus}
        error={readError}
        lockedReason={lockedReason}
        retry={retry}
        emptyTitle="Dashboard summary unavailable"
        emptyMessage="No center or devotee summary data has been loaded yet."
      >
        {/* Bento Grid Rows 1–3 */}
        <div className="grid">
          {/* Row 1-2 Left: Hero 2x2 */}
          <article className="card card--hero" data-testid="overview-card-active">
            <div className="tile-hero-layout">
              <div className="tile-hero-row">
                <div>
                  <span className="badge badge-kumkum">Today ({workspace.today})</span>
                  <h2 style={{ marginTop: '0.5rem' }}>Filled today {filledTodayCount} of {totalForRing}</h2>
                  <p className="stat-meta">{activeCount} active devotees · {pendingCount} pending approval</p>
                </div>
                <ProgressRing value={todayPct} label={`Filled today ${filledTodayCount} of ${totalForRing}`} />
              </div>
              <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                <span className="stat-meta" data-testid="filled-count">Filled {filled} of {total} this week</span>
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

          {/* Row 1-2 Right: Center averages 2x2 with five score bars */}
          <article className="card card--span2 stack" aria-label="Center score" data-testid="center-score">
            <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
              <div>
                <h2 style={{ margin: 0 }}>Center averages</h2>
                <p className="muted" style={{ margin: 0 }}>Filled {filled} of {total} · {avg === null ? '—' : `${avg}%`}</p>
              </div>
              <span className="badge badge-kumkum">BLOCKED / TEST_ONLY</span>
            </div>
            <div className="chart-box" role="list" aria-label="Five category averages">
              {dimensionAverages.map((item) => {
                const pct = item.value === null ? null : Math.max(0, Math.min(100, item.value));
                return (
                  <div className="chart-row" role="listitem" key={item.label}>
                    <strong>{item.label}</strong>
                    <div className="chart-track" aria-hidden="true">
                      <div className={`chart-fill chart-fill--${item.tone}`} style={{ width: `${pct ?? 0}%`, opacity: pct === null ? 0.15 : 1 }} />
                    </div>
                    <span className="mono">{pct === null ? '—' : `${pct}%`}</span>
                  </div>
                );
              })}
            </div>
            <div className="row-wrap">
              <button type="button" onClick={() => onNavigate('center-scores')}>Open center scores</button>
            </div>
          </article>

          {/* Row 3: Not filled for 7 days | Pending approvals | Send an update (wide) */}
          <article className="card stack" aria-label="Inactive devotees" data-testid="inactive-section">
            <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
              <span className="badge badge-neutral">
                <Clock size={14} strokeWidth={1.75} aria-hidden="true" />
                Quiet &gt; 7 days
              </span>
            </div>
            <p className="display-num" style={{ margin: 0 }}>{inactiveCount}</p>
            <p className="muted" style={{ margin: 0 }}>Not filled for 7 days · Private staff outreach only</p>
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
            <button type="button" onClick={() => onNavigate('access')}>Review access</button>
          </article>

          <article className="card card--wide card--sky stack">
            <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
              <span className="badge badge-neutral">
                <Bell size={14} strokeWidth={1.75} aria-hidden="true" />
                Updates
              </span>
              <span className="muted">{dataset.announcements.length} recent</span>
            </div>
            <h2 style={{ margin: 0 }}>Send an update</h2>
            <p className="muted" style={{ margin: 0 }}>
              {dataset.announcements[0]
                ? `Latest: ${dataset.announcements[0].title} (${dataset.announcements[0].audienceLabel})`
                : 'Schedule a center, batch, or organization announcement in IST.'}
            </p>
            <div className="row-wrap">
              <button type="button" className="btn-primary" onClick={() => onNavigate('compose')}>Send an update</button>
              <button type="button" onClick={() => onNavigate('updates')}>Updates feed</button>
              <button type="button" onClick={() => onNavigate('syllabus')}>Syllabus</button>
            </div>
          </article>

          {/* Row 4: Devotees table, full width, plain (cards below 640px) */}
          <article className="card card--full stack" data-testid="overview-devotees-card">
            <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
              <div>
                <h2 style={{ margin: 0 }}>Devotees</h2>
                <p className="muted" style={{ margin: 0 }}>Showing {previewDevotees.length} of {dataset.devotees.length} devotees in scope</p>
              </div>
              <button type="button" onClick={() => onNavigate('devotees')}>View all devotees</button>
            </div>

            {previewDevotees.length === 0 ? (
              <p className="muted">No devotees loaded.</p>
            ) : (
              <>
                <div className="table-wrap desktop-only-table">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Center &amp; batch</th>
                        <th>Status</th>
                        <th>Last card</th>
                        <th>Average</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {previewDevotees.map((row) => (
                        <tr key={row.userId}>
                          <td><strong>{row.displayName}</strong></td>
                          <td>{row.centerName || 'Unassigned'} · {row.batchName || '—'}</td>
                          <td>
                            <span className={`badge ${row.status === 'active' ? 'badge-ok' : 'badge-warn'}`}>
                              {row.status === 'active' && <CheckCircle2 size={14} strokeWidth={1.75} aria-hidden="true" />}
                              {row.status}
                            </span>
                          </td>
                          <td className="mono">{row.lastEntryDate ?? '—'}</td>
                          <td className="mono">{row.percentage === null ? '—' : `${row.percentage}%`}</td>
                          <td>
                            <button
                              type="button"
                              onClick={() => (onSelectDevotee ? onSelectDevotee(row.userId) : onNavigate('devotees'))}
                            >
                              Profile
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="mobile-list">
                  {previewDevotees.map((row) => (
                    <div className="card-subtle stack" key={row.userId}>
                      <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                        <strong>{row.displayName}</strong>
                        <span className="badge badge-neutral">{row.status}</span>
                      </div>
                      <p className="muted" style={{ margin: 0 }}>{row.centerName || 'Unassigned'} · {row.batchName || '—'}</p>
                      <p className="muted" style={{ margin: 0 }}>Last card: {row.lastEntryDate ?? '—'} · Avg: {row.percentage === null ? '—' : `${row.percentage}%`}</p>
                      <button type="button" onClick={() => (onSelectDevotee ? onSelectDevotee(row.userId) : onNavigate('devotees'))}>
                        View profile
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}
          </article>
        </div>
      </StatePanel>
    </section>
  );
}

export function CenterScoresScreen({ workspace }: { workspace: AdminWorkspaceData }) {
  const { readStatus, readError, lockedReason, retry, dataset, selectedWeekStart, setSelectedWeekStart, previewMode } = workspace;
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
  });

  const centerSummaries = useMemo(() => {
    return dataset.centers.map((center) => {
      const members = dataset.devotees.filter((d) => d.centerId === center.id && d.status === 'active');
      const eligible = members.filter((d) => !d.excludedFromAverages);
      const average = centerAverage(members);
      const filled = filledCount(members, selectedWeekStart);
      return {
        center,
        eligibleCount: eligible.length,
        average,
        filled: filled.filled,
        total: filled.total,
        hiddenReason: eligible.length < 5 ? 'Hidden below 5 eligible devotees' : 'Official score rules missing (BLOCKED)',
      };
    });
  }, [dataset.centers, dataset.devotees, selectedWeekStart]);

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
          <h1 id="center-scores-heading">Center scores</h1>
          <p className="muted">Week {selectedWeekStart} to {weekEnd} (Monday–Sunday IST). Sahadev and Sahadev-Working excluded from averages.</p>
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
          <button type="button" data-testid="center-scores-export" onClick={handleExport} disabled={centerSummaries.length === 0}>
            <Download size={18} strokeWidth={1.75} aria-hidden="true" />
            Export CSV
          </button>
        </div>
      </div>

      <BlockedBanner area="scoring" testId="center-scores-blocked" />
      <WriteStateBanner state={exportHook.state} error={exportHook.error} testIdPrefix="center-scores-write" />
      {exportMessage && <p className="muted" role="status">{exportMessage}</p>}

      <StatePanel
        status={readStatus}
        error={readError}
        lockedReason={lockedReason}
        retry={retry}
        emptyTitle="No center score rows"
        emptyMessage="Center score records are empty or require staff data hook wiring."
      >
        <div className="grid-cards">
          {centerSummaries.map((row) => (
            <article className="card" key={row.center.id} data-testid={`center-card-${row.center.id}`}>
              <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                <h2>{row.center.name}</h2>
                <span className="badge badge-warn">BLOCKED / TEST_ONLY</span>
              </div>
              <p className="stat-value">{row.average === null ? '—' : `${row.average}%`}</p>
              <p className="stat-meta" data-testid={`center-filled-${row.center.id}`}>
                Filled {row.filled} of {row.total} · {row.eligibleCount} eligible
              </p>
              <p className="muted">{row.hiddenReason}</p>
            </article>
          ))}
        </div>

        <ScoreChart
          title="Center average comparison (blocked until official score chart is supplied)"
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
                  <th>Scoring status</th>
                </tr>
              </thead>
              <tbody>
                {centerSummaries.map((row) => (
                  <tr key={row.center.id}>
                    <td>{row.center.name}</td>
                    <td>{row.eligibleCount}</td>
                    <td className="mono">{row.average === null ? '—' : `${row.average}%`}</td>
                    <td>Filled {row.filled} of {row.total}</td>
                    <td><span className="badge badge-warn">BLOCKED / TEST_ONLY</span></td>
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
                  <span className="badge badge-warn">BLOCKED / TEST_ONLY</span>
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
