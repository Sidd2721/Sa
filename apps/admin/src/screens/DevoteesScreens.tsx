import { useCallback, useEffect, useMemo, useState } from 'react';
import { toCsv, type AccountStatus, type DateString } from '@sadhana/shared';
import { BlockedBanner } from '../ui/BlockedBanner';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { RowActionMenu } from '../ui/RowActionMenu';
import { CategoryRadarChart, ScoreChart, TrendAreaChart, scoreTierInfo } from '../ui/ScoreChart';
import { AccountStatusBadge, StatePanel, WriteStateBanner } from '../ui/StatePanel';
import {
  confirmGuardianRpc,
  createAccountWithFunction,
  exportStaffDevoteesCsvRpc,
  fetchDevoteeDetailRpc,
  fetchStaffDevoteesPageRpc,
  formatDashboardDateTime,
  formatStaffError,
  resetTempPasswordWithFunction,
  staffActionRpc,
  staffMoveBatchRpc,
  staffReactivateRpc,
  useAdminWriteAction,
  useOnlineStatus,
  type AdminDevoteeRow,
  type AdminWorkspaceData,
  type CreateAccountResult,
  type DevoteeDetailPayload,
  type ResetTempPasswordResult,
} from '../ui/adminData';

const PAGE_SIZE = 50;
const CARDS_PAGE_SIZE = 30;

const TARGET_FIELD_LABELS: Record<string, string> = {
  reading: 'Reading',
  sp_lecture: 'SP lecture',
  sm_lecture: 'SM lecture',
  gs_ns_class: 'GS / NS class',
  brahmachari_class: 'Brahmachari class',
  seva: 'Seva',
  preaching: 'Preaching',
  sloka: 'Sloka',
};

export function CreateAccountPanel({
  workspace,
  staffRole = 'admin',
  staffCenterId = null,
  onCreated,
}: {
  workspace: AdminWorkspaceData;
  staffRole?: 'in_charge' | 'admin';
  staffCenterId?: string | null;
  onCreated?: () => void;
}) {
  const { dataset, previewMode, mutateDataset, retry } = workspace;
  const online = useOnlineStatus();

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteCenter, setInviteCenter] = useState(() => (staffRole === 'in_charge' && staffCenterId ? staffCenterId : ''));
  const [inviteBatch, setInviteBatch] = useState('');
  const [inviteRole, setInviteRole] = useState<'devotee' | 'in_charge' | 'admin'>('devotee');
  const [createdCredential, setCreatedCredential] = useState<
    (CreateAccountResult & { centerName?: string; batchName?: string }) | null
  >(null);
  const [copiedCreatedPassword, setCopiedCreatedPassword] = useState(false);

  useEffect(() => {
    if (staffRole === 'in_charge' && staffCenterId && !inviteCenter) {
      setInviteCenter(staffCenterId);
    }
  }, [staffRole, staffCenterId, inviteCenter]);

  const createAccountHook = useAdminWriteAction<{
    email: string;
    centerId: string;
    batchId: string;
    role: 'devotee' | 'in_charge' | 'admin';
  }>(
    previewMode,
    online,
    (input) => {
      const normalized = input.email.trim().toLowerCase();
      const center = dataset.centers.find((c) => c.id === input.centerId);
      const batch = dataset.batches.find((b) => b.id === input.batchId);
      const newUserId = `preview-${Date.now()}`;
      mutateDataset((curr) => {
        const newRow: AdminDevoteeRow = {
          userId: newUserId,
          displayName: normalized.split('@')[0] || 'New Devotee',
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
          status: 'active',
          accessUntil: null,
          isUnder18: false,
          guardianConfirmed: false,
          lastSeenAt: null,
          lastEntryDate: null,
          supportCode: 'NEWACC01',
        };
        return { ...curr, devotees: [newRow, ...curr.devotees] };
      });
      setCreatedCredential({
        ok: true,
        userId: newUserId,
        email: normalized,
        temporaryPassword: 'PreviewTempPass!1',
        mustChangePassword: true,
      });
      setCopiedCreatedPassword(false);
      setInviteEmail('');
      onCreated?.();
    },
    async (input) => {
      const created = await createAccountWithFunction({
        email: input.email,
        centerId: input.centerId,
        batchId: input.batchId,
        role: staffRole === 'in_charge' ? 'devotee' : input.role,
      });
      const center = dataset.centers.find((c) => c.id === input.centerId);
      const batch = dataset.batches.find((b) => b.id === input.batchId);
      setCreatedCredential({
        ...created,
        centerName: center?.name ?? '',
        batchName: batch?.name ?? '',
      });
      setCopiedCreatedPassword(false);
      setInviteEmail('');
      onCreated?.();
      retry();
      return true;
    },
  );

  return (
    <div className="card stack" data-testid="invite-panel">
      <h2>Create devotee account</h2>
      <p className="muted">
        Creates an account immediately with a one-time temporary password. In-charges may create devotee accounts only in their own center.
      </p>
      <WriteStateBanner state={createAccountHook.state} error={createAccountHook.error} testIdPrefix="invite-write" />
      {createdCredential && createdCredential.activatedExisting && (
        <div className="banner banner-ok stack" role="status" data-testid="activated-existing-account">
          <strong>Existing pending account activated</strong>
          <p style={{ margin: 0 }}>
            Access granted for <strong>{createdCredential.email}</strong> (existing Google/pending account activated in{' '}
            <strong>
              {createdCredential.centerName || 'selected center'} · {createdCredential.batchName || 'selected batch'}
            </strong>
            ).
          </p>
          <div className="row-wrap">
            <button
              type="button"
              data-testid="dismiss-activated-account"
              onClick={() => setCreatedCredential(null)}
            >
              Done
            </button>
          </div>
        </div>
      )}
      {createdCredential && !createdCredential.activatedExisting && createdCredential.temporaryPassword && (
        <div className="banner banner-warn stack" role="status" data-testid="temp-password-once">
          <strong>Temporary password — shown once</strong>
          <p style={{ margin: 0 }}>
            Account created for <strong>{createdCredential.email}</strong>. Share this password directly with the devotee now; it cannot be shown again after you dismiss or refresh.
          </p>
          <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
            <code className="mono">{createdCredential.temporaryPassword}</code>
            <div className="row-wrap">
              <button
                type="button"
                data-testid="copy-temp-password"
                onClick={() => {
                  if (createdCredential.temporaryPassword) {
                    void navigator.clipboard?.writeText(createdCredential.temporaryPassword);
                  }
                  setCopiedCreatedPassword(true);
                }}
              >
                {copiedCreatedPassword ? 'Copied' : 'Copy password'}
              </button>
              <button
                type="button"
                data-testid="dismiss-temp-password"
                onClick={() => setCreatedCredential(null)}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
      <form
        className="filter-bar"
        onSubmit={(event) => {
          event.preventDefault();
          void createAccountHook.run({ email: inviteEmail, centerId: inviteCenter, batchId: inviteBatch, role: inviteRole });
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
          <select
            data-testid="invite-center"
            value={inviteCenter}
            disabled={staffRole === 'in_charge' && Boolean(staffCenterId)}
            onChange={(e) => { setInviteCenter(e.target.value); setInviteBatch(''); }}
            required
          >
            <option value="">Select center</option>
            {(staffRole === 'admin'
              ? dataset.centers
              : dataset.centers.filter((c) => !staffCenterId || c.id === staffCenterId)
            ).map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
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
          <select
            data-testid="invite-role"
            value={staffRole === 'in_charge' ? 'devotee' : inviteRole}
            disabled={staffRole === 'in_charge'}
            onChange={(e) => setInviteRole(e.target.value as 'devotee' | 'in_charge' | 'admin')}
          >
            <option value="devotee">Devotee</option>
            {staffRole === 'admin' && <option value="in_charge">In-charge (admin only)</option>}
            {staffRole === 'admin' && <option value="admin">Admin (admin only)</option>}
          </select>
        </label>
        <button type="submit" className="btn-primary" data-testid="invite-submit" disabled={!inviteEmail.trim() || !inviteCenter || !inviteBatch || createAccountHook.state === 'saving'}>
          {createAccountHook.state === 'saving' ? 'Creating…' : 'Create account'}
        </button>
      </form>
    </div>
  );
}

export function DevoteesScreen({
  workspace,
  staffRole = 'admin',
  staffCenterId = null,
  onSelectDevotee,
}: {
  workspace: AdminWorkspaceData;
  staffRole?: 'in_charge' | 'admin';
  staffCenterId?: string | null;
  onSelectDevotee: (userId: string) => void;
}) {
  const { readStatus, readError, lockedReason, retry, dataset, previewMode, mutateDataset } = workspace;
  const online = useOnlineStatus();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | AccountStatus>('all');
  const [centerFilter, setCenterFilter] = useState('all');
  const [batchFilter, setBatchFilter] = useState('all');
  const [activityFilter, setActivityFilter] = useState<'all' | 'not_filled_week' | 'inactive_7d'>('all');
  const [sortOrder, setSortOrder] = useState<'name_asc' | 'name_desc' | 'last_entry_desc' | 'last_entry_asc'>('name_asc');
  const [page, setPage] = useState(1);

  const [serverPage, setServerPage] = useState<{ total: number; rows: AdminDevoteeRow[]; loading: boolean; error: string | null }>({
    total: 0,
    rows: [],
    loading: false,
    error: null,
  });

  const [showInvite, setShowInvite] = useState(false);
  const [rowSuspendTarget, setRowSuspendTarget] = useState<AdminDevoteeRow | null>(null);
  const [rowReactivateTarget, setRowReactivateTarget] = useState<AdminDevoteeRow | null>(null);

  const loadLivePage = useCallback(async () => {
    if (previewMode || !online || readStatus !== 'ready') return;
    setServerPage((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const res = await fetchStaffDevoteesPageRpc({
        search,
        status: statusFilter,
        centerId: centerFilter,
        batchId: batchFilter,
        activityFilter,
        sort: sortOrder,
        weekStart: workspace.selectedWeekStart,
        limit: PAGE_SIZE,
        offset: (page - 1) * PAGE_SIZE,
        today: workspace.today,
      });
      setServerPage({ total: res.total, rows: res.rows, loading: false, error: null });
    } catch (cause) {
      setServerPage((prev) => ({
        ...prev,
        loading: false,
        error: formatStaffError(cause, 'Unable to load devotees.'),
      }));
    }
  }, [previewMode, online, readStatus, search, statusFilter, centerFilter, batchFilter, activityFilter, sortOrder, workspace.selectedWeekStart, page, workspace.today]);

  useEffect(() => {
    void loadLivePage();
  }, [loadLivePage]);

  const exportCsvWrite = useAdminWriteAction<void>(
    previewMode,
    online,
    () => {
      const csv = toCsv(
        previewFiltered.map((row) => ({
          Name: row.displayName,
          Email: row.email,
          Center: row.centerName || 'Unassigned',
          Batch: row.batchName || '—',
          Status: row.status,
          LastCardDate: row.lastEntryDate ?? '—',
          SupportCode: row.supportCode ?? '—',
        })),
        ['Name', 'Email', 'Center', 'Batch', 'Status', 'LastCardDate', 'SupportCode'],
      );
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `sadhana-devotees-${workspace.today}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    },
    async () => {
      const res = await exportStaffDevoteesCsvRpc({
        search,
        status: statusFilter,
        centerId: centerFilter,
        batchId: batchFilter,
        weekStart: workspace.selectedWeekStart,
        today: workspace.today,
      });
      const blob = new Blob([res.csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `sadhana-devotees-${workspace.today}.csv`;
      link.click();
      URL.revokeObjectURL(url);
      return true;
    },
  );

  const rowActionWrite = useAdminWriteAction<{ kind: 'suspend' | 'reactivate'; userId: string }>(
    previewMode,
    online,
    (input) => {
      mutateDataset((curr) => ({
        ...curr,
        devotees: curr.devotees.map((d) =>
          d.userId === input.userId
            ? { ...d, status: input.kind === 'suspend' ? 'suspended' : 'active' }
            : d,
        ),
      }));
      setRowSuspendTarget(null);
      setRowReactivateTarget(null);
    },
    async (input) => {
      if (input.kind === 'suspend') {
        await staffActionRpc('suspend', input.userId);
        setRowSuspendTarget(null);
      } else {
        await staffReactivateRpc(input.userId);
        setRowReactivateTarget(null);
      }
      await loadLivePage();
      retry();
      return true;
    },
  );

  const previewFiltered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dataset.devotees.filter((row) => {
      if (statusFilter !== 'all' && row.status !== statusFilter) return false;
      if (centerFilter !== 'all' && row.centerId !== centerFilter) return false;
      if (batchFilter !== 'all' && row.batchId !== batchFilter) return false;
      if (
        q
        && !row.displayName.toLowerCase().includes(q)
        && !row.email.toLowerCase().includes(q)
        && !(row.supportCode ? row.supportCode.toLowerCase().includes(q) : false)
      ) {
        return false;
      }
      return true;
    });
  }, [dataset.devotees, search, statusFilter, centerFilter, batchFilter]);

  const totalCount = previewMode ? previewFiltered.length : serverPage.total;
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = previewMode
    ? previewFiltered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)
    : serverPage.rows;

  return (
    <section className="stack" aria-labelledby="devotees-heading" data-testid="screen-devotees">
      <div className="page-header">
        <div>
          <h1 id="devotees-heading">Devotees</h1>
          <p className="muted">Paginated directory (50 per page). Search by name, email, or support code.</p>
        </div>
        <div className="row-wrap">
          <button
            type="button"
            data-testid="devotees-export-csv"
            disabled={exportCsvWrite.state === 'saving'}
            onClick={() => void exportCsvWrite.run()}
          >
            {exportCsvWrite.state === 'saving' ? 'Exporting…' : 'Export CSV'}
          </button>
          <button type="button" className="btn-primary" data-testid="toggle-invite-panel" onClick={() => setShowInvite((v) => !v)}>
            {showInvite ? 'Close create account' : 'Create devotee account'}
          </button>
        </div>
      </div>

      {showInvite && (
        <CreateAccountPanel
          workspace={workspace}
          staffRole={staffRole}
          staffCenterId={staffCenterId}
          onCreated={() => void loadLivePage()}
        />
      )}

      <WriteStateBanner state={exportCsvWrite.state} error={exportCsvWrite.error} testIdPrefix="devotees-export-write" />
      <WriteStateBanner state={rowActionWrite.state} error={rowActionWrite.error} testIdPrefix="devotees-row-write" />

      <div className="card filter-bar" role="search" aria-label="Filter devotees">
        <label className="field">
          Search name, email, or support code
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
        <label className="field">
          Activity
          <select data-testid="devotees-filter-activity" value={activityFilter} onChange={(e) => { setActivityFilter(e.target.value as 'all' | 'not_filled_week' | 'inactive_7d'); setPage(1); }}>
            <option value="all">All activity</option>
            <option value="not_filled_week">Not filled this week</option>
            <option value="inactive_7d">Inactive 7+ days</option>
          </select>
        </label>
        <label className="field">
          Sort
          <select data-testid="devotees-sort" value={sortOrder} onChange={(e) => { setSortOrder(e.target.value as 'name_asc' | 'name_desc' | 'last_entry_desc' | 'last_entry_asc'); setPage(1); }}>
            <option value="name_asc">Name (A–Z)</option>
            <option value="name_desc">Name (Z–A)</option>
            <option value="last_entry_desc">Latest card first</option>
            <option value="last_entry_asc">Oldest card first</option>
          </select>
        </label>
      </div>

      <StatePanel
        status={serverPage.error ? 'error' : readStatus}
        error={serverPage.error ?? readError}
        lockedReason={lockedReason}
        retry={() => { retry(); void loadLivePage(); }}
        emptyTitle="No devotees loaded"
        emptyMessage="No devotees match your center scope yet."
      >
        {serverPage.loading && pageRows.length === 0 ? (
          <div className="card-subtle"><p className="muted">Loading devotees…</p></div>
        ) : pageRows.length === 0 ? (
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
                      <th>This week</th>
                      <th>Last card</th>
                      <th>Support code</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageRows.map((row) => (
                      <tr key={row.userId}>
                        <td>
                          <button type="button" className="btn-ghost" style={{ padding: '4px 8px', minHeight: '44px', justifyContent: 'flex-start' }} onClick={() => onSelectDevotee(row.userId)}>
                            <strong>{row.displayName || row.email}</strong>
                          </button>
                        </td>
                        <td className="mono">{row.email}</td>
                        <td>{row.centerName || 'Unassigned'} · {row.batchName || '—'}</td>
                        <td><AccountStatusBadge status={row.status} /></td>
                        <td className="mono">{row.daysFilledThisWeek ?? 0}d {row.weekPercentage != null ? `(${row.weekPercentage}%)` : ''}</td>
                        <td className="mono">{row.lastEntryDate ?? '—'}</td>
                        <td className="mono">{row.supportCode ?? '—'}</td>
                        <td>
                          <div className="row-wrap">
                            <button type="button" data-testid={`open-profile-${row.userId}`} onClick={() => onSelectDevotee(row.userId)}>
                              View profile
                            </button>
                            <RowActionMenu
                              label={`Actions for ${row.displayName || row.email}`}
                              testId={`devotee-row-menu-${row.userId}`}
                              actions={[
                                {
                                  id: 'profile',
                                  label: 'Open profile',
                                  onSelect: () => onSelectDevotee(row.userId),
                                },
                                row.status === 'suspended'
                                  ? {
                                      id: 'reactivate',
                                      label: 'Reactivate account',
                                      testId: `row-reactivate-${row.userId}`,
                                      onSelect: () => setRowReactivateTarget(row),
                                    }
                                  : {
                                      id: 'suspend',
                                      label: 'Suspend account',
                                      testId: `row-suspend-${row.userId}`,
                                      danger: true,
                                      onSelect: () => setRowSuspendTarget(row),
                                    },
                              ]}
                            />
                          </div>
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
                      <AccountStatusBadge status={row.status} />
                    </div>
                    <p className="mono muted" style={{ margin: 0 }}>{row.email}</p>
                    <p className="muted" style={{ margin: 0 }}>{row.centerName || 'Unassigned'} · {row.batchName || '—'}</p>
                    <p className="muted" style={{ margin: 0 }}>Last card: {row.lastEntryDate ?? '—'} · Support code: {row.supportCode ?? '—'}</p>
                    <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                      <button type="button" onClick={() => onSelectDevotee(row.userId)}>View profile</button>
                      <RowActionMenu
                        label={`Actions for ${row.displayName || row.email}`}
                        testId={`devotee-mobile-menu-${row.userId}`}
                        actions={[
                          row.status === 'suspended'
                            ? {
                                id: 'reactivate',
                                label: 'Reactivate account',
                                onSelect: () => setRowReactivateTarget(row),
                              }
                            : {
                                id: 'suspend',
                                label: 'Suspend account',
                                danger: true,
                                onSelect: () => setRowSuspendTarget(row),
                              },
                        ]}
                      />
                    </div>
                  </article>
                ))}
              </div>
            </div>

            <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
              <span className="muted">Showing {pageRows.length} of {totalCount} devotees (page {safePage} of {totalPages})</span>
              <div className="row-wrap">
                <button type="button" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>Previous</button>
                <button type="button" disabled={safePage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>Next</button>
              </div>
            </div>
          </>
        )}
      </StatePanel>

      <ConfirmDialog
        open={Boolean(rowSuspendTarget)}
        title="Confirm account suspension"
        summary={rowSuspendTarget ? `Suspend ${rowSuspendTarget.displayName} (${rowSuspendTarget.email})?` : ''}
        changes={[
          'Prevents sign-in and daily card access until restored by staff.',
          'Existing access ends cleanly.',
        ]}
        confirmLabel="Suspend account"
        testId="confirm-row-suspend-dialog"
        busy={rowActionWrite.state === 'saving'}
        onCancel={() => setRowSuspendTarget(null)}
        onConfirm={() => {
          if (rowSuspendTarget) {
            void rowActionWrite.run({ kind: 'suspend', userId: rowSuspendTarget.userId });
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(rowReactivateTarget)}
        title="Confirm account reactivation"
        summary={rowReactivateTarget ? `Reactivate ${rowReactivateTarget.displayName} (${rowReactivateTarget.email})?` : ''}
        changes={[
          'Restores active access to daily cards and center updates.',
        ]}
        confirmLabel="Reactivate account"
        danger={false}
        testId="confirm-row-reactivate-dialog"
        busy={rowActionWrite.state === 'saving'}
        onCancel={() => setRowReactivateTarget(null)}
        onConfirm={() => {
          if (rowReactivateTarget) {
            void rowActionWrite.run({ kind: 'reactivate', userId: rowReactivateTarget.userId });
          }
        }}
      />
    </section>
  );
}

type ProfileTab = 'cards' | 'scores' | 'updates' | 'activity' | 'access';

export function DevoteeProfileScreen({
  workspace,
  staffRole = 'admin',
  userId,
  onBack,
}: {
  workspace: AdminWorkspaceData;
  staffRole?: 'in_charge' | 'admin';
  userId: string | null;
  onBack: () => void;
}) {
  const { readStatus, readError, lockedReason, retry, dataset, previewMode, mutateDataset } = workspace;
  const online = useOnlineStatus();
  const [tab, setTab] = useState<ProfileTab>('cards');
  const [detail, setDetail] = useState<DevoteeDetailPayload | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [unlockDate, setUnlockDate] = useState<DateString>(workspace.today);
  const [unlockReason, setUnlockReason] = useState('');
  const [accessUntilInput, setAccessUntilInput] = useState('');
  const [moveCenter, setMoveCenter] = useState('');
  const [moveBatch, setMoveBatch] = useState('');
  const [moveFromDate, setMoveFromDate] = useState<DateString>(workspace.today);
  const [guardianName, setGuardianName] = useState('');
  const [guardianContact, setGuardianContact] = useState('');
  const [showGuardianForm, setShowGuardianForm] = useState(false);
  const [confirmSuspend, setConfirmSuspend] = useState(false);
  const [confirmReactivate, setConfirmReactivate] = useState(false);
  const [cardsOffset, setCardsOffset] = useState(0);
  const [confirmResetPassword, setConfirmResetPassword] = useState(false);
  const [resetCredential, setResetCredential] = useState<ResetTempPasswordResult | null>(null);
  const [copiedResetPassword, setCopiedResetPassword] = useState(false);

  const loadLiveDetail = useCallback(async () => {
    if (previewMode || !online || !userId) return;
    setDetail(null);
    setDetailLoading(true);
    setDetailError(null);
    try {
      const payload = await fetchDevoteeDetailRpc(userId, workspace.today, CARDS_PAGE_SIZE, cardsOffset);
      setDetail(payload);
    } catch (cause) {
      setDetailError(formatStaffError(cause, 'Unable to load devotee profile.'));
    } finally {
      setDetailLoading(false);
    }
  }, [previewMode, online, userId, workspace.today, cardsOffset]);

  useEffect(() => {
    void loadLiveDetail();
  }, [loadLiveDetail]);

  const fallbackDevotee = dataset.devotees.find((d) => d.userId === userId) ?? null;
  const devotee = detail?.devotee ?? fallbackDevotee;
  const cards = detail?.cards ?? ((userId && dataset.cardsByUser[userId]) || []);
  const cardsTotal = detail?.cardsTotal ?? cards.length;
  const weeksSummary = detail?.weeksSummary ?? [];
  const loginEvents = detail?.loginEvents ?? ((userId && dataset.loginEventsByUser[userId]) || []);
  const assignments = detail?.assignments ?? [];
  const consents = detail?.consents ?? [];
  const unlockedDates = detail?.unlockedDates ?? [];

  useEffect(() => {
    setAccessUntilInput(devotee?.accessUntil ?? '');
    if (devotee?.centerId && !moveCenter) setMoveCenter(devotee.centerId);
    if (devotee?.batchId && !moveBatch) setMoveBatch(devotee.batchId);
  }, [devotee?.userId, devotee?.accessUntil, devotee?.centerId, devotee?.batchId, moveCenter, moveBatch]);

  useEffect(() => {
    setCardsOffset(0);
    setResetCredential(null);
    setConfirmResetPassword(false);
    setCopiedResetPassword(false);
  }, [userId]);

  const resetPasswordWrite = useAdminWriteAction<void>(
    previewMode,
    online,
    () => {
      if (!devotee) return;
      setResetCredential({
        ok: true,
        userId: devotee.userId,
        email: devotee.email,
        temporaryPassword: 'PreviewResetPass!1',
      });
      setCopiedResetPassword(false);
      setConfirmResetPassword(false);
    },
    async () => {
      if (!devotee) return false;
      const result = await resetTempPasswordWithFunction(devotee.userId);
      setResetCredential(result);
      setCopiedResetPassword(false);
      setConfirmResetPassword(false);
      return true;
    },
  );

  const profileWrite = useAdminWriteAction<{ kind: 'suspend' | 'reactivate' | 'approve' | 'guardian' | 'access_until' | 'move' | 'unlock' }>(
    previewMode,
    online,
    (input) => {
      if (!devotee) return;
      if (input.kind === 'suspend') {
        mutateDataset((curr) => ({
          ...curr,
          devotees: curr.devotees.map((d) => (d.userId === devotee.userId ? { ...d, status: 'suspended' } : d)),
        }));
        setConfirmSuspend(false);
      } else if (input.kind === 'reactivate') {
        mutateDataset((curr) => ({
          ...curr,
          devotees: curr.devotees.map((d) => (d.userId === devotee.userId ? { ...d, status: 'active' } : d)),
        }));
        setConfirmReactivate(false);
      } else if (input.kind === 'approve') {
        mutateDataset((curr) => ({
          ...curr,
          devotees: curr.devotees.map((d) => (d.userId === devotee.userId ? { ...d, status: 'active', joinedOn: workspace.today } : d)),
        }));
      } else if (input.kind === 'guardian') {
        mutateDataset((curr) => ({
          ...curr,
          devotees: curr.devotees.map((d) => (d.userId === devotee.userId ? { ...d, guardianConfirmed: true } : d)),
        }));
        setShowGuardianForm(false);
        setGuardianName('');
        setGuardianContact('');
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
    },
    async (input) => {
      if (!devotee) return false;
      if (input.kind === 'suspend') {
        await staffActionRpc('suspend', devotee.userId);
        setConfirmSuspend(false);
      } else if (input.kind === 'reactivate') {
        await staffReactivateRpc(devotee.userId);
        setConfirmReactivate(false);
      } else if (input.kind === 'approve') {
        await staffActionRpc('approve', devotee.userId);
      } else if (input.kind === 'guardian') {
        await confirmGuardianRpc(devotee.userId, guardianName, guardianContact);
        setShowGuardianForm(false);
        setGuardianName('');
        setGuardianContact('');
      } else if (input.kind === 'access_until') {
        await staffActionRpc('access_until', devotee.userId, { access_until: accessUntilInput || null });
      } else if (input.kind === 'move') {
        await staffMoveBatchRpc({
          userId: devotee.userId,
          batchId: moveBatch,
          centerId: moveCenter || devotee.centerId || null,
          fromDate: moveFromDate || workspace.today,
        });
      } else if (input.kind === 'unlock') {
        await staffActionRpc('unlock_date', devotee.userId, {
          card_date: unlockDate,
          reason: unlockReason.trim(),
        });
        setUnlockReason('');
      }
      await loadLiveDetail();
      retry();
      return true;
    },
  );

  const tabs: { id: ProfileTab; label: string }[] = [
    { id: 'cards', label: 'Cards' },
    { id: 'scores', label: 'Scores' },
    { id: 'updates', label: 'Updates' },
    { id: 'activity', label: 'Activity' },
    { id: 'access', label: 'Access' },
  ];

  const currentWeekDimensions = useMemo(() => {
    if (weeksSummary[0]?.dimensions) {
      return weeksSummary[0].dimensions;
    }
    const keys = ['soul', 'body', 'seva', 'reading', 'hearing'] as const;
    const out = { soul: null as number | null, body: null as number | null, seva: null as number | null, reading: null as number | null, hearing: null as number | null };
    for (const k of keys) {
      const vals = cards.map((c) => c.dimensions[k]).filter((v): v is number => v !== null && Number.isFinite(v));
      out[k] = vals.length > 0 ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : null;
    }
    return out;
  }, [weeksSummary, cards]);

  const averagePct = useMemo(() => {
    if (weeksSummary[0]?.overallPercentage !== null && weeksSummary[0]?.overallPercentage !== undefined) {
      return weeksSummary[0].overallPercentage;
    }
    const scored = cards.filter((c) => c.percentage !== null);
    if (scored.length === 0) return null;
    return Math.round((scored.reduce((s, c) => s + (c.percentage ?? 0), 0) / scored.length) * 10) / 10;
  }, [weeksSummary, cards]);

  const formatEntrySummary = (entry: Readonly<Record<string, unknown>> | null | undefined): string => {
    if (!entry) return '—';
    const parts: string[] = [];
    if (entry.sleep) parts.push(`Sleep ${String(entry.sleep)}`);
    if (entry.wake) parts.push(`Wake ${String(entry.wake)}`);
    if (entry.day_rest != null) parts.push(`Rest ${String(entry.day_rest)}m`);
    if (entry.chanting != null) parts.push(`${String(entry.chanting)}r`);
    if (entry.reading != null) parts.push(`Read ${String(entry.reading)}m`);
    if (entry.sp_lecture != null) parts.push(`SP ${String(entry.sp_lecture)}m`);
    if (entry.sm_lecture != null) parts.push(`SM ${String(entry.sm_lecture)}m`);
    if (entry.gs_ns_class != null) parts.push(`GS/NS ${String(entry.gs_ns_class)}m`);
    if (entry.brahmachari_class != null) parts.push(`BC ${String(entry.brahmachari_class)}m`);
    if (entry.seva != null) parts.push(`Seva ${String(entry.seva)}m`);
    if (entry.preaching != null) parts.push(`Preach ${String(entry.preaching)}m`);
    if (entry.sloka != null) parts.push(`Sloka ${String(entry.sloka)}`);
    const morningDone = ['mangal_aarti', 'narasimha_aarti', 'tulasi_aarti', 'guru_puja', 'morning_class'].filter((k) => entry[k] === true).length;
    if (morningDone > 0) parts.push(`Morning ${morningDone}/5`);
    return parts.length > 0 ? parts.join(' · ') : '—';
  };

  const blockedByGuardian = Boolean(devotee?.isUnder18 && !devotee?.guardianConfirmed);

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
            {averagePct !== null && (
              <span className={`badge ${scoreTierInfo(averagePct).badgeClass}`} data-testid="profile-overall-score">
                Avg {averagePct}% · {scoreTierInfo(averagePct).label}
              </span>
            )}
            {devotee.supportCode && (
              <span className="badge badge-neutral mono" data-testid="profile-support-code">
                Code: {devotee.supportCode}
              </span>
            )}
            <span className="badge badge-ok" data-testid="profile-view-logged-badge">
              Profile view logged
            </span>
            {devotee.accessUntil && devotee.accessUntil < workspace.today && (
              <span className="badge badge-danger" data-testid="profile-access-expired-badge">
                Access expired ({devotee.accessUntil})
              </span>
            )}
            <AccountStatusBadge status={devotee.status} testId="profile-status" />
          </div>
        )}
      </div>

      <WriteStateBanner state={profileWrite.state} error={profileWrite.error} testIdPrefix="profile-write" />

      <StatePanel
        status={detailError ? 'error' : detailLoading && !devotee ? 'loading' : readStatus}
        error={detailError ?? readError}
        lockedReason={lockedReason}
        retry={() => { retry(); void loadLiveDetail(); }}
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
                            <th>Card Details</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {cards.map((card) => (
                            <tr key={card.id}>
                              <td className="mono">{card.cardDate}</td>
                              <td>{card.complete ? 'Complete' : 'Incomplete'}</td>
                              <td className="mono">
                                {card.percentage === null ? '—' : `${card.percentage}%`}
                                {card.earned != null && card.maximum != null ? ` (${card.earned} of ${card.maximum})` : ''}
                                {card.bodyRawEarned != null && card.bodyRawEarned < 0 && card.bodyMaximum != null && (
                                  <span className="muted" style={{ display: 'block' }}>
                                    Body: {card.bodyPercentage ?? 0}% (raw {card.bodyRawEarned} of {card.bodyMaximum})
                                  </span>
                                )}
                              </td>
                              <td className="muted" style={{ fontSize: 'var(--text-caption)' }}>
                                <div>{formatEntrySummary(card.entry)}</div>
                                {card.reasons && card.reasons.length > 0 && (
                                  <ul style={{ margin: '4px 0 0', paddingLeft: '16px' }}>
                                    {card.reasons.map((reason, rIdx) => (
                                      <li key={rIdx}>{reason}</li>
                                    ))}
                                  </ul>
                                )}
                              </td>
                              <td>
                                <span className={`badge ${card.scoreBlocked || card.testOnly ? 'badge-warn' : 'badge-ok'}`}>
                                  {card.scoreBlocked || card.testOnly ? 'Being confirmed' : 'Scored'}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  {cardsTotal > CARDS_PAGE_SIZE && (
                    <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                      <span className="muted">
                        Showing {cardsOffset + 1}–{Math.min(cardsOffset + cards.length, cardsTotal)} of {cardsTotal} cards
                      </span>
                      <div className="row-wrap">
                        <button type="button" disabled={cardsOffset <= 0} onClick={() => setCardsOffset((o) => Math.max(0, o - CARDS_PAGE_SIZE))}>
                          Newer cards
                        </button>
                        <button type="button" disabled={cardsOffset + CARDS_PAGE_SIZE >= cardsTotal} onClick={() => setCardsOffset((o) => o + CARDS_PAGE_SIZE)}>
                          Older cards
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {unlockedDates.length > 0 && (
                  <div className="card stack">
                    <h2>Unlocked dates</h2>
                    <ul className="stack" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                      {unlockedDates.map((u) => (
                        <li key={u.cardDate} className="card-subtle">
                          <strong className="mono">{u.cardDate}</strong> — {u.reason}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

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
                    Reason
                    <input type="text" value={unlockReason} minLength={2} maxLength={500} onChange={(e) => setUnlockReason(e.target.value)} required placeholder="Travel / illness" />
                  </label>
                  <button type="submit" data-testid="unlock-date-submit" disabled={unlockReason.trim().length < 2 || profileWrite.state === 'saving'}>
                    Unlock date
                  </button>
                </form>
              </div>
            )}

            {tab === 'scores' && (
              <div className="stack" role="tabpanel" data-testid="profile-panel-scores">
                <BlockedBanner area="scoring" />
                {weeksSummary.length > 0 && (
                  <div className="card stack" data-testid="profile-4-weeks">
                    <h2>Last 4 weeks</h2>
                    <div className="table-wrap">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Week</th>
                            <th>Batch</th>
                            <th>Filled</th>
                            <th>Overall</th>
                            <th>Soul / Body / Seva</th>
                            <th>Reading / Hearing</th>
                          </tr>
                        </thead>
                        <tbody>
                          {weeksSummary.map((wk) => (
                            <tr key={wk.weekStart}>
                              <td className="mono">{wk.weekStart} to {wk.weekEnd}</td>
                              <td>{wk.batchName}</td>
                              <td className="mono">{wk.filledDays} of {Math.max(wk.filledDays, wk.pastDays || 1)}</td>
                              <td className="mono">{wk.overallPercentage === null ? '—' : `${wk.overallPercentage}%`}</td>
                              <td className="mono">
                                {wk.dimensions.soul ?? '—'}% / {wk.dimensions.body ?? '—'}% / {wk.dimensions.seva ?? '—'}%
                                {wk.body.rawEarned < 0 && wk.body.maximum > 0 && (
                                  <span className="muted" style={{ display: 'block' }}>
                                    Body raw {wk.body.rawEarned} of {wk.body.maximum}
                                  </span>
                                )}
                              </td>
                              <td className="mono">
                                {wk.dimensions.reading ?? '—'}% / {wk.dimensions.hearing ?? '—'}%
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {weeksSummary[0] && (
                  <div className="card stack" data-testid="profile-weekly-targets">
                    <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                      <h2 style={{ margin: 0 }}>Current week batch targets ({weeksSummary[0].batchName})</h2>
                      <span className="badge badge-warn">Wake-up &amp; chanting: being confirmed</span>
                    </div>
                    <div className="grid-cards">
                      {Object.entries(weeksSummary[0].targets)
                        .filter(([, item]) => item.target !== null)
                        .map(([key, item]) => (
                          <div className="card-subtle stack" key={key}>
                            <strong>{TARGET_FIELD_LABELS[key] ?? key}</strong>
                            <span className="stat-value">
                              {Math.round(item.percentage ?? 0)}%
                            </span>
                            <span className="muted mono">
                              {TARGET_FIELD_LABELS[key] ?? key} {item.done} of {item.target} {key === 'sloka' ? 'slokas' : 'min'} ({Math.round(item.percentage ?? 0)}%)
                            </span>
                          </div>
                        ))}
                    </div>
                    <p className="muted" style={{ margin: 0 }}>
                      Wake-up: marks not set yet. Unfilled today does not count as missed until today&apos;s card is saved.
                    </p>
                  </div>
                )}

                <div className="card stack" data-testid="profile-score-explanations">
                  <h2>How scores are worked out</h2>
                  <ul className="stack" style={{ margin: 0, paddingLeft: '18px' }}>
                    <li><strong>Soul ({currentWeekDimensions.soul ?? '—'}%):</strong> Average of Morning program, Reading, Lectures/Classes, and Sloka percentages (untracked items omitted).</li>
                    <li><strong>Body ({currentWeekDimensions.body ?? '—'}%):</strong> Sleep and Day rest marks over past days and today if saved (missed past days = 0; weekly Body floors at 0%).</li>
                    <li><strong>Seva ({currentWeekDimensions.seva ?? '—'}%):</strong> Average of your batch&apos;s Seva and Preaching target percentages.</li>
                    <li><strong>Reading ({currentWeekDimensions.reading ?? '—'}%):</strong> Weekly reading minutes divided by your batch target (capped at 100%).</li>
                    <li><strong>Hearing ({currentWeekDimensions.hearing ?? '—'}%):</strong> Average of your batch&apos;s lecture and class target percentages.</li>
                  </ul>
                </div>

                <div className="grid">
                  <ScoreChart
                    title="5-Category Summary (Soul, Body, Seva, Reading, Hearing)"
                    testId="profile-dimension-chart"
                    items={[
                      { label: 'Soul', value: currentWeekDimensions.soul, tone: 'gold' },
                      { label: 'Body', value: currentWeekDimensions.body, tone: 'sky' },
                      { label: 'Seva', value: currentWeekDimensions.seva, tone: 'leaf' },
                      { label: 'Reading', value: currentWeekDimensions.reading, tone: 'gold' },
                      { label: 'Hearing', value: currentWeekDimensions.hearing, tone: 'teal' },
                    ]}
                  />
                  <CategoryRadarChart
                    title="Sadhana Balance Radar"
                    dimensions={currentWeekDimensions}
                    testId="profile-dimension-radar"
                  />
                </div>
                <TrendAreaChart
                  title="Recent Card Score Trend (%)"
                  testId="profile-score-trend"
                  points={[...cards].slice(0, 14).reverse().map((c) => ({
                    label: c.cardDate.slice(5),
                    value: c.percentage,
                  }))}
                />
              </div>
            )}

            {tab === 'updates' && (
              <div className="card stack" role="tabpanel" data-testid="profile-panel-updates">
                <h2>Recent announcements in scope</h2>
                {dataset.announcements.filter((a) => !a.deletedAt).length === 0 ? (
                  <p className="muted">No active updates yet.</p>
                ) : (
                  <ul className="stack" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                    {dataset.announcements.filter((a) => !a.deletedAt).map((post) => (
                      <li className="card-subtle" key={post.id}>
                        <strong>{post.title}</strong>
                        <p className="muted">{formatDashboardDateTime(post.publishAt)} · {post.audienceLabel}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {tab === 'activity' && (
              <div className="stack" role="tabpanel" data-testid="profile-panel-activity">
                <div className="card stack">
                  <h2>Card &amp; Sadhana Activity</h2>
                  <p className="muted">
                    Last seen: {formatDashboardDateTime(devotee.lastSeenAt)} · Last entry date: {devotee.lastEntryDate ?? '—'} · Recent cards: {cards.length}
                  </p>
                  {cards.length === 0 ? (
                    <p className="muted">No card activity recorded for this devotee yet.</p>
                  ) : (
                    <div className="table-wrap">
                      <table className="data-table">
                        <thead>
                          <tr><th>Card Date</th><th>Saved At</th><th>Score</th><th>Summary</th></tr>
                        </thead>
                        <tbody>
                          {cards.slice(0, 15).map((card) => (
                            <tr key={card.id}>
                              <td className="mono">{card.cardDate}</td>
                              <td className="mono">{formatDashboardDateTime(card.lastSavedAt ?? null)}</td>
                              <td className="mono">{card.percentage === null ? '—' : `${card.percentage}%`}</td>
                              <td className="muted" style={{ fontSize: 'var(--text-caption)' }}>{formatEntrySummary(card.entry)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div className="card stack">
                  <h2>12-month sign-in history</h2>
                  {loginEvents.length === 0 ? (
                    <p className="muted">No recent sign-in events recorded.</p>
                  ) : (
                    <div className="table-wrap">
                      <table className="data-table">
                        <thead>
                          <tr><th>Date &amp; time</th><th>Method</th></tr>
                        </thead>
                        <tbody>
                          {loginEvents.map((ev) => (
                            <tr key={ev.id}>
                              <td className="mono">{formatDashboardDateTime(ev.createdAt)}</td>
                              <td>{ev.provider}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {consents.length > 0 && (
                  <div className="card stack">
                    <h3>Recorded consents</h3>
                    <div className="table-wrap">
                      <table className="data-table">
                        <thead>
                          <tr><th>Kind</th><th>Version</th><th>Granted</th><th>Date</th></tr>
                        </thead>
                        <tbody>
                          {consents.map((c, idx) => (
                            <tr key={`${c.kind}-${c.version}-${idx}`}>
                              <td>{c.kind}</td>
                              <td className="mono">{c.version}</td>
                              <td>{c.granted ? 'Yes' : 'No'}</td>
                              <td className="mono">{formatDashboardDateTime(c.confirmedAt ?? c.createdAt)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}

            {tab === 'access' && (
              <div className="card stack" role="tabpanel" data-testid="profile-panel-access">
                <h2>Account access &amp; assignments</h2>
                <p className="row-wrap">
                  <span>Status:</span>
                  <AccountStatusBadge status={devotee.status} />
                  <span>
                    · Under 18: {devotee.isUnder18 ? (devotee.guardianConfirmed ? 'Guardian confirmed' : 'Awaiting guardian confirmation') : 'No'}
                  </span>
                </p>

                {devotee.status === 'pending' && (
                  <div className="card-subtle stack">
                    <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                      <div>
                        <strong>Pending approval</strong>
                        <p className="muted" style={{ margin: 0 }}>
                          {blockedByGuardian
                            ? 'Approval is blocked until guardian consent is confirmed.'
                            : 'Approve this devotee to activate their center access.'}
                        </p>
                      </div>
                      <div className="row-wrap">
                        {blockedByGuardian && (
                          <button type="button" data-testid="profile-confirm-guardian-btn" onClick={() => setShowGuardianForm(true)}>
                            Confirm guardian
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn-primary"
                          data-testid="profile-approve-btn"
                          disabled={blockedByGuardian || profileWrite.state === 'saving'}
                          onClick={() => void profileWrite.run({ kind: 'approve' })}
                        >
                          Approve
                        </button>
                      </div>
                    </div>

                    {showGuardianForm && (
                      <form
                        className="filter-bar"
                        onSubmit={(e) => {
                          e.preventDefault();
                          void profileWrite.run({ kind: 'guardian' });
                        }}
                      >
                        <label className="field">
                          Guardian full name
                          <input required minLength={2} value={guardianName} onChange={(e) => setGuardianName(e.target.value)} />
                        </label>
                        <label className="field">
                          Guardian phone/contact
                          <input required minLength={5} value={guardianContact} onChange={(e) => setGuardianContact(e.target.value)} />
                        </label>
                        <button type="submit" className="btn-primary" data-testid="profile-guardian-submit" disabled={profileWrite.state === 'saving'}>Save guardian confirmation</button>
                        <button type="button" onClick={() => setShowGuardianForm(false)}>Cancel</button>
                      </form>
                    )}
                  </div>
                )}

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
                  <button
                    type="button"
                    data-testid="profile-save-access-until"
                    disabled={profileWrite.state === 'saving'}
                    onClick={() => void profileWrite.run({ kind: 'access_until' })}
                  >
                    Update access-until
                  </button>
                </div>

                <div className="filter-bar">
                  {staffRole === 'admin' && (
                    <label className="field">
                      Move to center
                      <select value={moveCenter} onChange={(e) => { setMoveCenter(e.target.value); setMoveBatch(''); }}>
                        <option value="">Select center</option>
                        {dataset.centers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    </label>
                  )}
                  <label className="field">
                    Move to batch
                    <select data-testid="profile-move-batch-select" value={moveBatch} onChange={(e) => setMoveBatch(e.target.value)}>
                      <option value="">Select batch</option>
                      {dataset.batches.filter((b) => !(moveCenter || devotee.centerId) || b.centerId === (moveCenter || devotee.centerId)).map((b) => (
                        <option key={b.id} value={b.id}>{b.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    Effective from date
                    <input type="date" value={moveFromDate} onChange={(e) => setMoveFromDate(e.target.value as DateString)} />
                  </label>
                  <button
                    type="button"
                    data-testid="profile-move-assignment"
                    disabled={!moveBatch || profileWrite.state === 'saving'}
                    onClick={() => void profileWrite.run({ kind: 'move' })}
                  >
                    Move batch
                  </button>
                </div>

                {assignments.length > 0 && (
                  <div className="stack">
                    <h3>Assignment history</h3>
                    <div className="table-wrap">
                      <table className="data-table">
                        <thead>
                          <tr><th>From</th><th>To</th><th>Center</th><th>Batch</th></tr>
                        </thead>
                        <tbody>
                          {assignments.map((a) => (
                            <tr key={a.id}>
                              <td className="mono">{a.fromDate}</td>
                              <td className="mono">{a.toDate ?? 'Current'}</td>
                              <td>{a.centerName}</td>
                              <td>{a.batchName}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                <div className="card-subtle stack">
                  <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                    <div>
                      <strong>Reset temporary password</strong>
                      <p className="muted" style={{ margin: 0 }}>
                        Generates a new one-time temporary password and requires the devotee to change it on next sign-in.
                      </p>
                    </div>
                    <button
                      type="button"
                      className="btn-secondary"
                      data-testid="profile-reset-password-btn"
                      disabled={resetPasswordWrite.state === 'saving'}
                      onClick={() => setConfirmResetPassword(true)}
                    >
                      Reset temporary password
                    </button>
                  </div>
                  <WriteStateBanner state={resetPasswordWrite.state} error={resetPasswordWrite.error} testIdPrefix="profile-reset-password-write" />
                  {resetCredential && (
                    <div className="banner banner-warn stack" role="status" data-testid="profile-temp-password-once">
                      <strong>New temporary password — shown once</strong>
                      <p style={{ margin: 0 }}>
                        Share this temporary password securely with <strong>{resetCredential.email || devotee.email}</strong>. It cannot be viewed again after leaving this screen.
                      </p>
                      <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                        <code className="mono">{resetCredential.temporaryPassword}</code>
                        <div className="row-wrap">
                          <button
                            type="button"
                            data-testid="profile-copy-temp-password"
                            onClick={() => {
                              void navigator.clipboard?.writeText(resetCredential.temporaryPassword);
                              setCopiedResetPassword(true);
                            }}
                          >
                            {copiedResetPassword ? 'Copied' : 'Copy password'}
                          </button>
                          <button
                            type="button"
                            data-testid="profile-dismiss-temp-password"
                            onClick={() => setResetCredential(null)}
                          >
                            Done
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="card-subtle row-wrap" style={{ justifyContent: 'space-between' }}>
                  <div>
                    <strong>{devotee.status === 'suspended' ? 'Reactivate account' : 'Suspend account'}</strong>
                    <p className="muted" style={{ margin: 0 }}>
                      {devotee.status === 'suspended'
                        ? 'Restores active dashboard and daily card access for this devotee.'
                        : 'Prevents sign-in and daily card access until restored by staff.'}
                    </p>
                  </div>
                  {devotee.status === 'suspended' ? (
                    <button
                      type="button"
                      className="btn-primary"
                      data-testid="profile-reactivate-btn"
                      onClick={() => setConfirmReactivate(true)}
                    >
                      Reactivate devotee
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn-danger"
                      data-testid="profile-suspend-btn"
                      onClick={() => setConfirmSuspend(true)}
                    >
                      Suspend devotee
                    </button>
                  )}
                </div>

                <ConfirmDialog
                  open={confirmSuspend}
                  title="Confirm account suspension"
                  summary={`You are about to suspend ${devotee.displayName} (${devotee.email}).`}
                  changes={[
                    `Profile status changes from "${devotee.status}" to "suspended".`,
                    'The devotee loses active access to cards and updates.',
                    'An entry is recorded in the staff audit log.',
                  ]}
                  confirmLabel="Suspend account"
                  testId="confirm-suspend-dialog"
                  busy={profileWrite.state === 'saving'}
                  onCancel={() => setConfirmSuspend(false)}
                  onConfirm={() => void profileWrite.run({ kind: 'suspend' })}
                />

                <ConfirmDialog
                  open={confirmReactivate}
                  title="Confirm account reactivation"
                  summary={`You are about to reactivate ${devotee.displayName} (${devotee.email}).`}
                  changes={[
                    'Profile status changes from "suspended" to "active".',
                    'The devotee regains active access to their center and daily cards.',
                    'An entry is recorded in the staff audit log.',
                  ]}
                  confirmLabel="Reactivate account"
                  danger={false}
                  testId="confirm-reactivate-dialog"
                  busy={profileWrite.state === 'saving'}
                  onCancel={() => setConfirmReactivate(false)}
                  onConfirm={() => void profileWrite.run({ kind: 'reactivate' })}
                />

                <ConfirmDialog
                  open={confirmResetPassword}
                  title="Confirm temporary password reset"
                  summary={`You are about to issue a new temporary password for ${devotee.displayName} (${devotee.email}).`}
                  changes={[
                    'Replaces the current password with a newly generated one-time password.',
                    'Sets must_change_password so the devotee chooses a new password on next sign-in.',
                  ]}
                  confirmLabel="Reset password"
                  danger={false}
                  testId="confirm-reset-password-dialog"
                  busy={resetPasswordWrite.state === 'saving'}
                  onCancel={() => setConfirmResetPassword(false)}
                  onConfirm={() => void resetPasswordWrite.run()}
                />
              </div>
            )}
          </>
        )}
      </StatePanel>
    </section>
  );
}
