import { useEffect, useMemo, useState } from 'react';
import type { AccountStatus, DateString } from '@sadhana/shared';
import { BlockedBanner } from '../ui/BlockedBanner';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { ScoreChart } from '../ui/ScoreChart';
import { StatePanel, WriteStateBanner } from '../ui/StatePanel';
import {
  formatIstDateTime,
  useAdminWriteAction,
  useOnlineStatus,
  type AdminDevoteeRow,
  type AdminWorkspaceData,
} from '../ui/adminData';

const PAGE_SIZE = 50;

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!;
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

type BulkPreviewRow = {
  line: number;
  email: string;
  centerId: string;
  batchId: string;
  error: string | null;
};

export function DevoteesScreen({
  workspace,
  onSelectDevotee,
}: {
  workspace: AdminWorkspaceData;
  onSelectDevotee: (userId: string) => void;
}) {
  const { readStatus, readError, lockedReason, retry, dataset, previewMode, mutateDataset } = workspace;
  const online = useOnlineStatus();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | AccountStatus>('all');
  const [centerFilter, setCenterFilter] = useState('all');
  const [batchFilter, setBatchFilter] = useState('all');
  const [page, setPage] = useState(1);

  const [showInvite, setShowInvite] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteCenter, setInviteCenter] = useState('');
  const [inviteBatch, setInviteBatch] = useState('');
  const [inviteRole, setInviteRole] = useState<'devotee' | 'in_charge' | 'admin'>('devotee');
  const [bulkText, setBulkText] = useState('');
  const [bulkPreview, setBulkPreview] = useState<BulkPreviewRow[]>([]);

  const inviteHook = useAdminWriteAction<{
    email: string;
    centerId: string;
    batchId: string;
    role: 'devotee' | 'in_charge' | 'admin';
  }>(previewMode, online, (input) => {
    const normalized = input.email.trim().toLowerCase();
    const center = dataset.centers.find((c) => c.id === input.centerId);
    const batch = dataset.batches.find((b) => b.id === input.batchId);
    mutateDataset((curr) => {
      const existing = curr.devotees.find((d) => d.email === normalized);
      if (existing) {
        if (existing.status === 'pending' && !existing.centerId) {
          return {
            ...curr,
            devotees: curr.devotees.map((d) =>
              d.userId === existing.userId
                ? {
                    ...d,
                    status: 'active',
                    centerId: input.centerId,
                    centerName: center?.name ?? '',
                    batchId: input.batchId,
                    batchName: batch?.name ?? '',
                    joinedOn: workspace.today,
                  }
                : d,
            ),
          };
        }
        return curr;
      }
      const newRow: AdminDevoteeRow = {
        userId: `preview-${Date.now()}`,
        displayName: normalized.split('@')[0] || 'Invited Devotee',
        email: normalized,
        centerId: input.centerId,
        centerName: center?.name ?? '',
        batchId: input.batchId,
        batchName: batch?.name ?? '',
        joinedOn: workspace.today,
        excludedFromAverages: batch?.excludeFromAverages ?? false,
        percentage: null,
        filledDates: [],
        lastActivityDate: null,
        status: 'pending',
        accessUntil: null,
        isUnder18: false,
        guardianConfirmed: false,
        lastSeenAt: null,
        lastEntryDate: null,
      };
      return { ...curr, devotees: [newRow, ...curr.devotees] };
    });
    setInviteEmail('');
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dataset.devotees.filter((row) => {
      if (statusFilter !== 'all' && row.status !== statusFilter) return false;
      if (centerFilter !== 'all' && row.centerId !== centerFilter) return false;
      if (batchFilter !== 'all' && row.batchId !== batchFilter) return false;
      if (q && !row.displayName.toLowerCase().includes(q) && !row.email.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [dataset.devotees, search, statusFilter, centerFilter, batchFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const runBulkDryRun = () => {
    const lines = bulkText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const seenEmails = new Set<string>();
    const results: BulkPreviewRow[] = lines.map((line, index) => {
      const [rawEmail = '', rawCenter = '', rawBatch = ''] = parseCsvLine(line);
      const email = rawEmail.trim().toLowerCase();
      let error: string | null = null;
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        error = 'Invalid email address';
      } else if (seenEmails.has(email)) {
        error = 'Duplicate email in CSV';
      } else {
        const existing = dataset.devotees.find((d) => d.email.trim().toLowerCase() === email);
        if (existing && (existing.status === 'active' || existing.status === 'suspended')) {
          error = `Existing ${existing.status} account cannot be invited (T10)`;
        } else if (existing && existing.status === 'pending' && existing.centerId) {
          error = 'Pending account already has a center (T10)';
        } else if (existing && existing.status !== 'pending') {
          error = `Account status is ${existing.status} (T10)`;
        } else {
          const batch = dataset.batches.find((b) => b.id === rawBatch || b.name.toLowerCase() === rawBatch.toLowerCase());
          const center = dataset.centers.find((c) => c.id === rawCenter || c.name.toLowerCase() === rawCenter.toLowerCase());
          if (!center) error = 'Unknown center';
          else if (!batch || batch.centerId !== center.id) error = 'Batch does not belong to center';
        }
      }
      seenEmails.add(email);
      return { line: index + 1, email, centerId: rawCenter, batchId: rawBatch, error };
    });
    setBulkPreview(results);
  };

  return (
    <section className="stack" aria-labelledby="devotees-heading" data-testid="screen-devotees">
      <div className="page-header">
        <div>
          <h1 id="devotees-heading">Devotees</h1>
          <p className="muted">Paginated directory (50 per page). Search by name or email, filter by center, batch, or status.</p>
        </div>
        <button type="button" className="btn-primary" data-testid="toggle-invite-panel" onClick={() => setShowInvite((v) => !v)}>
          {showInvite ? 'Close invite panel' : 'Invite devotees'}
        </button>
      </div>

      {showInvite && (
        <div className="card stack" data-testid="invite-panel">
          <h2>Invite devotee or bulk CSV dry-run</h2>
          <p className="muted">In-charges may invite devotees only to their own center. Late invites activate only verified pending accounts with no center.</p>
          <WriteStateBanner state={inviteHook.state} error={inviteHook.error} testIdPrefix="invite-write" />
          <form
            className="filter-bar"
            onSubmit={(event) => {
              event.preventDefault();
              void inviteHook.run({ email: inviteEmail, centerId: inviteCenter, batchId: inviteBatch, role: inviteRole });
            }}
          >
            <label className="field">
              Email
              <input
                type="email"
                required
                data-testid="invite-email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="devotee@example.org"
              />
            </label>
            <label className="field">
              Center
              <select data-testid="invite-center" value={inviteCenter} onChange={(e) => { setInviteCenter(e.target.value); setInviteBatch(''); }} required>
                <option value="">Select center</option>
                {dataset.centers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label className="field">
              Batch
              <select data-testid="invite-batch" value={inviteBatch} onChange={(e) => setInviteBatch(e.target.value)} required>
                <option value="">Select batch</option>
                {dataset.batches.filter((b) => !inviteCenter || b.centerId === inviteCenter).map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </label>
            <label className="field">
              Role
              <select data-testid="invite-role" value={inviteRole} onChange={(e) => setInviteRole(e.target.value as 'devotee' | 'in_charge' | 'admin')}>
                <option value="devotee">Devotee</option>
                <option value="in_charge">In-charge (admin only)</option>
                <option value="admin">Admin (admin only)</option>
              </select>
            </label>
            <button type="submit" className="btn-primary" data-testid="invite-submit" disabled={!inviteEmail.trim() || !inviteCenter || !inviteBatch}>
              Send invite
            </button>
          </form>

          <div className="card-subtle stack">
            <label className="field">
              CSV bulk-invite dry-run (columns: email, center, batch)
              <textarea
                data-testid="bulk-invite-csv"
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder="devotee1@example.org, TEST_ONLY Mumbai Center, TEST_ONLY Batch A"
              />
            </label>
            <div className="row-wrap">
              <button type="button" data-testid="bulk-invite-dry-run" onClick={runBulkDryRun} disabled={!bulkText.trim()}>
                Run dry-run check
              </button>
            </div>
            {bulkPreview.length > 0 && (
              <div className="table-wrap" data-testid="bulk-invite-results">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Line</th>
                      <th>Email</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bulkPreview.map((row) => (
                      <tr key={row.line}>
                        <td>{row.line}</td>
                        <td className="mono">{row.email || '—'}</td>
                        <td>
                          {row.error ? (
                            <span className="badge badge-danger">{row.error}</span>
                          ) : (
                            <span className="badge badge-ok">Ready</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="card filter-bar" role="search" aria-label="Filter devotees">
        <label className="field">
          Search name or email
          <input
            type="search"
            data-testid="devotees-search"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder="Search…"
          />
        </label>
        <label className="field">
          Status
          <select data-testid="devotees-filter-status" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value as 'all' | AccountStatus); setPage(1); }}>
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="pending">Pending</option>
            <option value="suspended">Suspended</option>
            <option value="expired">Expired</option>
            <option value="blocked">Blocked</option>
          </select>
        </label>
        <label className="field">
          Center
          <select data-testid="devotees-filter-center" value={centerFilter} onChange={(e) => { setCenterFilter(e.target.value); setBatchFilter('all'); setPage(1); }}>
            <option value="all">All centers</option>
            {dataset.centers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label className="field">
          Batch
          <select data-testid="devotees-filter-batch" value={batchFilter} onChange={(e) => { setBatchFilter(e.target.value); setPage(1); }}>
            <option value="all">All batches</option>
            {dataset.batches.filter((b) => centerFilter === 'all' || b.centerId === centerFilter).map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
        </label>
      </div>

      <StatePanel
        status={readStatus}
        error={readError}
        lockedReason={lockedReason}
        retry={retry}
        emptyTitle="No devotees loaded"
        emptyMessage="Adjust filters or connect staff devotee-list data hooks."
      >
        {pageRows.length === 0 ? (
          <div className="card-subtle" data-testid="devotees-filtered-empty">
            <p>No devotees match the active search or filters.</p>
          </div>
        ) : (
          <>
            <div className="card stack">
              <div className="table-wrap desktop-only-table">
                <table className="data-table" data-testid="devotees-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Center &amp; Batch</th>
                    <th>Status</th>
                    <th>Last card</th>
                    <th>Score</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((row) => (
                    <tr key={row.userId}>
                      <td><strong>{row.displayName}</strong></td>
                      <td className="mono">{row.email}</td>
                      <td>{row.centerName || 'Unassigned'} · {row.batchName || '—'}</td>
                      <td><span className="badge badge-neutral">{row.status}</span></td>
                      <td className="mono">{row.lastEntryDate ?? '—'}</td>
                      <td className="mono">{row.percentage === null ? '—' : `${row.percentage}%`}</td>
                      <td>
                        <button type="button" data-testid={`open-profile-${row.userId}`} onClick={() => onSelectDevotee(row.userId)}>
                          View profile
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mobile-list" data-testid="devotees-mobile-list">
              {pageRows.map((row) => (
                <article className="card-subtle stack" key={row.userId}>
                  <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                    <strong>{row.displayName}</strong>
                    <span className="badge badge-neutral">{row.status}</span>
                  </div>
                  <p className="mono muted" style={{ margin: 0 }}>{row.email}</p>
                  <p className="muted" style={{ margin: 0 }}>{row.centerName || 'Unassigned'} · {row.batchName || '—'}</p>
                  <p className="muted" style={{ margin: 0 }}>Last card: {row.lastEntryDate ?? '—'} · Score: {row.percentage === null ? '—' : `${row.percentage}%`}</p>
                  <button type="button" onClick={() => onSelectDevotee(row.userId)}>View profile</button>
                </article>
              ))}
            </div>
            </div>

            <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
              <span className="muted">Showing {pageRows.length} of {filtered.length} devotees (page {safePage} of {totalPages})</span>
              <div className="row-wrap">
                <button type="button" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>Previous</button>
                <button type="button" disabled={safePage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>Next</button>
              </div>
            </div>
          </>
        )}
      </StatePanel>
    </section>
  );
}

type ProfileTab = 'cards' | 'scores' | 'syllabus' | 'updates' | 'activity' | 'access';

export function DevoteeProfileScreen({
  workspace,
  userId,
  onBack,
}: {
  workspace: AdminWorkspaceData;
  userId: string | null;
  onBack: () => void;
}) {
  const { readStatus, readError, lockedReason, retry, dataset, previewMode, mutateDataset } = workspace;
  const online = useOnlineStatus();
  const [tab, setTab] = useState<ProfileTab>('cards');
  const [unlockDate, setUnlockDate] = useState<DateString>(workspace.today);
  const [unlockReason, setUnlockReason] = useState('');
  const [accessUntilInput, setAccessUntilInput] = useState('');
  const [moveCenter, setMoveCenter] = useState('');
  const [moveBatch, setMoveBatch] = useState('');
  const [confirmSuspend, setConfirmSuspend] = useState(false);

  const devotee = dataset.devotees.find((d) => d.userId === userId) ?? null;
  const cards = (userId && dataset.cardsByUser[userId]) || [];
  const loginEvents = (userId && dataset.loginEventsByUser[userId]) || [];

  useEffect(() => {
    setAccessUntilInput(devotee?.accessUntil ?? '');
  }, [devotee?.userId, devotee?.accessUntil]);

  const profileWrite = useAdminWriteAction<{ kind: string }>(previewMode, online, (input) => {
    if (!devotee) return;
    if (input.kind === 'suspend') {
      mutateDataset((curr) => ({
        ...curr,
        devotees: curr.devotees.map((d) => (d.userId === devotee.userId ? { ...d, status: 'suspended' } : d)),
        auditLog: [
          {
            id: `audit-${Date.now()}`,
            createdAt: new Date().toISOString(),
            actorLabel: 'staff@sadhana',
            action: 'suspend',
            targetLabel: devotee.email,
            detailSummary: 'status -> suspended',
          },
          ...curr.auditLog,
        ],
      }));
      setConfirmSuspend(false);
    } else if (input.kind === 'access_until') {
      mutateDataset((curr) => ({
        ...curr,
        devotees: curr.devotees.map((d) =>
          d.userId === devotee.userId ? { ...d, accessUntil: (accessUntilInput || null) as DateString | null } : d,
        ),
      }));
    } else if (input.kind === 'move' && moveCenter && moveBatch) {
      const center = dataset.centers.find((c) => c.id === moveCenter);
      const batch = dataset.batches.find((b) => b.id === moveBatch);
      mutateDataset((curr) => ({
        ...curr,
        devotees: curr.devotees.map((d) =>
          d.userId === devotee.userId
            ? {
                ...d,
                centerId: moveCenter,
                centerName: center?.name ?? d.centerName,
                batchId: moveBatch,
                batchName: batch?.name ?? d.batchName,
                excludedFromAverages: batch?.excludeFromAverages ?? false,
              }
            : d,
        ),
      }));
    } else if (input.kind === 'unlock') {
      setUnlockReason('');
    }
  });

  const tabs: { id: ProfileTab; label: string }[] = [
    { id: 'cards', label: 'Cards' },
    { id: 'scores', label: 'Scores' },
    { id: 'syllabus', label: 'Syllabus' },
    { id: 'updates', label: 'Updates' },
    { id: 'activity', label: 'Activity' },
    { id: 'access', label: 'Access' },
  ];

  return (
    <section className="stack" aria-labelledby="profile-heading" data-testid="screen-devotee-profile">
      <div className="page-header">
        <div>
          <button type="button" data-testid="profile-back" onClick={onBack}>Back to devotees</button>
          <h1 id="profile-heading" style={{ marginTop: '0.5rem' }}>{devotee ? devotee.displayName : 'Devotee profile'}</h1>
          {devotee && (
            <p className="muted">
              {devotee.email} · {devotee.centerName || 'No center'} · {devotee.batchName || 'No batch'} · Joined {devotee.joinedOn}
            </p>
          )}
        </div>
        {devotee && (
          <div className="row-wrap">
            <span className="badge badge-ok" data-testid="profile-view-logged-badge">
              Profile view logged
            </span>
            {devotee.accessUntil && devotee.accessUntil < workspace.today && (
              <span className="badge badge-danger" data-testid="profile-access-expired-badge">
                Access expired ({devotee.accessUntil})
              </span>
            )}
            <span className="badge badge-neutral" data-testid="profile-status">{devotee.status}</span>
          </div>
        )}
      </div>

      <WriteStateBanner state={profileWrite.state} error={profileWrite.error} testIdPrefix="profile-write" />

      <StatePanel
        status={readStatus}
        error={readError}
        lockedReason={lockedReason}
        retry={retry}
        emptyTitle="No devotee selected"
        emptyMessage="Select a devotee from the Devotees directory to inspect their profile."
      >
        {!devotee ? (
          <div className="card-subtle" data-testid="profile-not-found">
            <p>Select a devotee from the Devotees list first.</p>
          </div>
        ) : (
          <>
            <div className="tabs-bar" role="tablist" aria-label="Devotee profile tabs">
              {tabs.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  className="tab-btn"
                  aria-selected={tab === item.id}
                  data-testid={`profile-tab-${item.id}`}
                  onClick={() => setTab(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {tab === 'cards' && (
              <div className="stack" role="tabpanel" data-testid="profile-panel-cards">
                <div className="card stack">
                  <h2>Daily cards</h2>
                  {cards.length === 0 ? (
                    <p className="muted">No cards saved for this devotee yet.</p>
                  ) : (
                    <div className="table-wrap">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Date</th>
                            <th>Complete</th>
                            <th>Score</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {cards.map((card) => (
                            <tr key={card.id}>
                              <td className="mono">{card.cardDate}</td>
                              <td>{card.complete ? 'Complete' : 'Incomplete'}</td>
                              <td className="mono">{card.percentage === null ? '—' : `${card.percentage}%`}</td>
                              <td><span className="badge badge-warn">{card.testOnly ? 'TEST_ONLY / BLOCKED' : 'Scored'}</span></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <form
                  className="card filter-bar"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void profileWrite.run({ kind: 'unlock' });
                  }}
                >
                  <label className="field">
                    Unlock missed date
                    <input type="date" value={unlockDate} onChange={(e) => setUnlockDate(e.target.value as DateString)} required />
                  </label>
                  <label className="field">
                    Reason (audited)
                    <input type="text" value={unlockReason} minLength={2} maxLength={500} onChange={(e) => setUnlockReason(e.target.value)} required placeholder="Travel / illness" />
                  </label>
                  <button type="submit" data-testid="unlock-date-submit" disabled={unlockReason.trim().length < 2}>
                    Unlock date
                  </button>
                </form>
              </div>
            )}

            {tab === 'scores' && (
              <div className="stack" role="tabpanel" data-testid="profile-panel-scores">
                <BlockedBanner area="scoring" />
                <ScoreChart
                  title="Dimension breakdown (Soul, Body, Seva, Reading, Hearing)"
                  testId="profile-dimension-chart"
                  items={[
                    { label: 'Soul', value: cards[0]?.dimensions.soul ?? null, tone: 'gold' },
                    { label: 'Body', value: cards[0]?.dimensions.body ?? null, tone: 'sky' },
                    { label: 'Seva', value: cards[0]?.dimensions.seva ?? null, tone: 'leaf' },
                    { label: 'Reading', value: cards[0]?.dimensions.reading ?? null, tone: 'gold' },
                    { label: 'Hearing', value: cards[0]?.dimensions.hearing ?? null, tone: 'teal' },
                  ]}
                />
              </div>
            )}

            {tab === 'syllabus' && (
              <div className="stack" role="tabpanel" data-testid="profile-panel-syllabus">
                <BlockedBanner area="syllabus" />
                <div className="card">
                  <h2>Camp &amp; Vani progress</h2>
                  {dataset.syllabusItems.length === 0 ? (
                    <p className="muted">No official syllabus items are configured yet.</p>
                  ) : (
                    <ul className="stack">
                      {dataset.syllabusItems.map((item) => (
                        <li key={item.id}>{item.kind.toUpperCase()}: {item.title}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}

            {tab === 'updates' && (
              <div className="card stack" role="tabpanel" data-testid="profile-panel-updates">
                <h2>Updates &amp; acknowledgements</h2>
                {dataset.announcements.length === 0 ? (
                  <p className="muted">No updates targeted to this devotee yet.</p>
                ) : (
                  <ul className="stack" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                    {dataset.announcements.map((post) => (
                      <li className="card-subtle" key={post.id}>
                        <strong>{post.title}</strong>
                        <p className="muted">{formatIstDateTime(post.publishAt)} · {post.audienceLabel}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {tab === 'activity' && (
              <div className="card stack" role="tabpanel" data-testid="profile-panel-activity">
                <h2>Activity &amp; 12-month sign-in history</h2>
                <p className="muted">Last seen: {formatIstDateTime(devotee.lastSeenAt)} · Last entry date: {devotee.lastEntryDate ?? '—'}</p>
                {loginEvents.length === 0 ? (
                  <p className="muted">No recent sign-in events recorded.</p>
                ) : (
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr><th>Timestamp (IST)</th><th>Provider</th></tr>
                      </thead>
                      <tbody>
                        {loginEvents.map((ev) => (
                          <tr key={ev.id}>
                            <td className="mono">{formatIstDateTime(ev.createdAt)}</td>
                            <td>{ev.provider}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {tab === 'access' && (
              <div className="card stack" role="tabpanel" data-testid="profile-panel-access">
                <h2>Account access &amp; assignments</h2>
                <p>Status: <span className="badge badge-neutral">{devotee.status}</span> · Under 18: {devotee.isUnder18 ? (devotee.guardianConfirmed ? 'Guardian confirmed' : 'Awaiting guardian confirmation') : 'No'}</p>

                <div className="filter-bar">
                  <label className="field">
                    Access until (optional)
                    <input
                      type="date"
                      data-testid="profile-access-until-input"
                      value={accessUntilInput}
                      onChange={(e) => setAccessUntilInput(e.target.value)}
                    />
                  </label>
                  <button
                    type="button"
                    data-testid="profile-clear-access-until"
                    onClick={() => setAccessUntilInput('')}
                  >
                    Clear date
                  </button>
                  <button type="button" data-testid="profile-save-access-until" onClick={() => void profileWrite.run({ kind: 'access_until' })}>
                    Update access-until
                  </button>
                </div>

                <div className="filter-bar">
                  <label className="field">
                    Move to center (admin only)
                    <select value={moveCenter} onChange={(e) => { setMoveCenter(e.target.value); setMoveBatch(''); }}>
                      <option value="">Select center</option>
                      {dataset.centers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </label>
                  <label className="field">
                    Move to batch
                    <select value={moveBatch} onChange={(e) => setMoveBatch(e.target.value)}>
                      <option value="">Select batch</option>
                      {dataset.batches.filter((b) => !moveCenter || b.centerId === moveCenter).map((b) => (
                        <option key={b.id} value={b.id}>{b.name}</option>
                      ))}
                    </select>
                  </label>
                  <button type="button" data-testid="profile-move-assignment" disabled={!moveCenter || !moveBatch} onClick={() => void profileWrite.run({ kind: 'move' })}>
                    Move assignment
                  </button>
                </div>

                <div className="card-subtle row-wrap" style={{ justifyContent: 'space-between' }}>
                  <div>
                    <strong>Suspend account</strong>
                    <p className="muted">Prevents sign-in and daily card access until restored by staff.</p>
                  </div>
                  <button
                    type="button"
                    className="btn-danger"
                    data-testid="profile-suspend-btn"
                    disabled={devotee.status === 'suspended'}
                    onClick={() => setConfirmSuspend(true)}
                  >
                    Suspend devotee
                  </button>
                </div>

                <ConfirmDialog
                  open={confirmSuspend}
                  title="Confirm account suspension"
                  summary={`You are about to suspend ${devotee.displayName} (${devotee.email}).`}
                  changes={[
                    `Profile status changes from "${devotee.status}" to "suspended".`,
                    'The devotee loses active read/write access to cards and updates.',
                    'An immutable entry is recorded in the staff audit log.',
                  ]}
                  confirmLabel="Suspend account"
                  testId="confirm-suspend-dialog"
                  busy={profileWrite.state === 'saving'}
                  onCancel={() => setConfirmSuspend(false)}
                  onConfirm={() => void profileWrite.run({ kind: 'suspend' })}
                />
              </div>
            )}
          </>
        )}
      </StatePanel>
    </section>
  );
}
