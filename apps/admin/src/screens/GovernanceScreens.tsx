import { useEffect, useMemo, useState } from 'react';
import { toCsv, type DateString } from '@sadhana/shared';
import { appBuildInfo } from '../config';
import { BlockedBanner } from '../ui/BlockedBanner';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { RowActionMenu } from '../ui/RowActionMenu';
import { AccountStatusBadge, StatePanel, WriteStateBanner } from '../ui/StatePanel';
import { CreateAccountPanel } from './DevoteesScreens';
import {
  adminCreateCenterOrBatchRpc,
  adminMigrateLegacyBatchRpc,
  adminRenameBatchRpc,
  adminRenameCenterRpc,
  adminSetAppConfigRpc,
  applyRescoreRpc,
  confirmGuardianRpc,
  fetchStaffDevoteesPageRpc,
  formatDashboardDateTime,
  previewRescoreRpc,
  rollbackRescoreRpc,
  staffActionRpc,
  staffReactivateRpc,
  useAdminWriteAction,
  useOnlineStatus,
  type AdminDevoteeRow,
  type AdminWorkspaceData,
  type RescoreApplyResult,
  type RescorePreviewResult,
} from '../ui/adminData';

export function InactiveScreen({
  workspace,
  onSelectDevotee,
}: {
  workspace: AdminWorkspaceData;
  onSelectDevotee: (userId: string) => void;
}) {
  const { readStatus, readError, lockedReason, retry, inactive, dataset, previewMode } = workspace;
  const online = useOnlineStatus();
  const [centerFilter, setCenterFilter] = useState('all');
  const [search, setSearch] = useState('');

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const base = !previewMode && dataset.inactiveRows.length >= 0
      ? dataset.inactiveRows
      : (inactive.data ?? [])
          .map((item) => dataset.devotees.find((d) => d.userId === item.userId))
          .filter((d): d is NonNullable<typeof d> => Boolean(d))
          .map((d) => ({
            userId: d.userId,
            displayName: d.displayName,
            email: d.email,
            centerId: d.centerId,
            centerName: d.centerName,
            batchId: d.batchId,
            batchName: d.batchName,
            joinedOn: d.joinedOn,
            lastEntryDate: d.lastActivityDate,
            lastSeenAt: d.lastSeenAt,
          }));

    return base
      .filter((d) => (centerFilter === 'all' ? true : d.centerId === centerFilter))
      .filter((d) => (!q ? true : d.displayName.toLowerCase().includes(q) || d.email.toLowerCase().includes(q)));
  }, [previewMode, dataset.inactiveRows, dataset.devotees, inactive.data, centerFilter, search]);

  const downloadCsv = ({ csv }: { csv: string }) => {
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `sadhana-inactive-${workspace.today}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const exportHook = useAdminWriteAction<{ csv: string }>(
    previewMode,
    online,
    downloadCsv,
    async (input) => {
      downloadCsv(input);
      return true;
    },
  );

  return (
    <section className="stack" aria-labelledby="inactive-heading" data-testid="screen-inactive">
      <div className="page-header">
        <div>
          <h1 id="inactive-heading">Inactive over 7 days</h1>
          <p className="muted">Calculated from last activity date, or 7 days after joining for new accounts.</p>
        </div>
        <button
          type="button"
          data-testid="inactive-export"
          disabled={rows.length === 0 || exportHook.state === 'saving'}
          onClick={() => {
            const csv = toCsv(
              rows.map((r) => ({
                Name: r.displayName,
                Email: r.email,
                Center: r.centerName,
                JoinedOn: r.joinedOn,
                LastActivity: r.lastEntryDate ?? 'None yet',
              })),
              ['Name', 'Email', 'Center', 'JoinedOn', 'LastActivity'],
            );
            void exportHook.run({ csv });
          }}
        >
          Export private CSV
        </button>
      </div>

      <aside className="banner banner-neutral" data-testid="inactive-privacy-notice" role="note">
        <strong>Private staff care list</strong>
        <p style={{ margin: 0 }}>Kept private and neutral for gentle outreach. Do not share publicly, rank, or publish inactive names.</p>
      </aside>

      <WriteStateBanner state={exportHook.state} error={exportHook.error} testIdPrefix="inactive-write" />

      <div className="card filter-bar">
        <label className="field">
          Search
          <input type="search" data-testid="inactive-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name or email…" />
        </label>
        <label className="field">
          Center
          <select data-testid="inactive-filter-center" value={centerFilter} onChange={(e) => setCenterFilter(e.target.value)}>
            <option value="all">All centers</option>
            {dataset.centers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
      </div>

      <StatePanel
        status={readStatus}
        error={readError}
        lockedReason={lockedReason}
        retry={retry}
        emptyTitle="No inactive devotees"
        emptyMessage="No devotees are currently over 7 days inactive."
      >
        {rows.length === 0 ? (
          <div className="card-subtle" data-testid="inactive-empty-list">
            <p>No devotees currently match the 7-day inactive threshold.</p>
          </div>
        ) : (
          <div className="card stack">
            <div className="table-wrap desktop-only-table">
              <table className="data-table" data-testid="inactive-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Center &amp; Batch</th>
                    <th>Joined</th>
                    <th>Last activity</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.userId}>
                      <td>{row.displayName}</td>
                      <td>{row.centerName} · {row.batchName}</td>
                      <td className="mono">{row.joinedOn}</td>
                      <td className="mono">{row.lastEntryDate ?? 'No card yet'}</td>
                      <td><span className="badge badge-neutral">Quiet &gt; 7 days</span></td>
                      <td>
                        <button type="button" onClick={() => onSelectDevotee(row.userId)}>Open profile</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mobile-list">
              {rows.map((row) => (
                <article className="card-subtle stack" key={row.userId}>
                  <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                    <strong>{row.displayName}</strong>
                    <span className="badge badge-neutral">Quiet &gt; 7 days</span>
                  </div>
                  <p className="muted" style={{ margin: 0 }}>{row.centerName} · {row.batchName}</p>
                  <p className="muted" style={{ margin: 0 }}>Joined {row.joinedOn} · Last card: {row.lastEntryDate ?? 'No card yet'}</p>
                  <button type="button" onClick={() => onSelectDevotee(row.userId)}>Open profile</button>
                </article>
              ))}
            </div>
          </div>
        )}
      </StatePanel>
    </section>
  );
}

export function AccessScreen({
  workspace,
  staffRole = 'admin',
  staffCenterId = null,
}: {
  workspace: AdminWorkspaceData;
  staffRole?: 'in_charge' | 'admin';
  staffCenterId?: string | null;
}) {
  const { readStatus, readError, lockedReason, retry, dataset, previewMode, mutateDataset } = workspace;
  const online = useOnlineStatus();

  const [guardianTarget, setGuardianTarget] = useState<string>('');
  const [guardianName, setGuardianName] = useState('');
  const [guardianContact, setGuardianContact] = useState('');

  const [livePending, setLivePending] = useState<AdminDevoteeRow[] | null>(null);
  const [liveSuspended, setLiveSuspended] = useState<AdminDevoteeRow[] | null>(null);

  const [defaultCenterId, setDefaultCenterId] = useState(() => (staffRole === 'in_charge' && staffCenterId ? staffCenterId : ''));
  const [defaultBatchId, setDefaultBatchId] = useState('');
  const [rowAssignments, setRowAssignments] = useState<Record<string, { centerId: string; batchId: string }>>({});
  const [selectedPendingIds, setSelectedPendingIds] = useState<Record<string, boolean>>({});

  const [suspendTarget, setSuspendTarget] = useState<{ userId: string; name: string; email: string; currentStatus: string } | null>(null);
  const [reactivateTarget, setReactivateTarget] = useState<{ userId: string; name: string; email: string } | null>(null);

  useEffect(() => {
    if (staffRole === 'in_charge' && staffCenterId && !defaultCenterId) {
      setDefaultCenterId(staffCenterId);
    }
  }, [staffRole, staffCenterId, defaultCenterId]);

  useEffect(() => {
    if (previewMode || !online || readStatus !== 'ready') return undefined;
    let active = true;
    void Promise.all([
      fetchStaffDevoteesPageRpc({ status: 'pending', limit: 50, offset: 0, today: workspace.today }),
      fetchStaffDevoteesPageRpc({ status: 'suspended', limit: 50, offset: 0, today: workspace.today }),
    ]).then(([pendingRes, suspendedRes]) => {
      if (!active) return;
      setLivePending(pendingRes.rows);
      setLiveSuspended(suspendedRes.rows);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [previewMode, online, readStatus, workspace.today, dataset.devotees]);

  const accessWrite = useAdminWriteAction<{
    type: 'approve' | 'approve_bulk' | 'guardian' | 'suspend' | 'reactivate';
    userId?: string;
    centerId?: string;
    batchId?: string;
    approvals?: Array<{ userId: string; centerId: string; batchId: string }>;
  }>(
    previewMode,
    online,
    (input) => {
      if (input.type === 'approve' && input.userId) {
        const center = dataset.centers.find((c) => c.id === input.centerId);
        const batch = dataset.batches.find((b) => b.id === input.batchId);
        mutateDataset((curr) => ({
          ...curr,
          devotees: curr.devotees.map((d) =>
            d.userId === input.userId
              ? {
                  ...d,
                  centerId: input.centerId ?? d.centerId,
                  centerName: center?.name ?? d.centerName,
                  batchId: input.batchId ?? d.batchId,
                  batchName: batch?.name ?? d.batchName,
                  status: 'active',
                  joinedOn: d.joinedOn || workspace.today,
                }
              : d,
          ),
        }));
        setSelectedPendingIds((prev) => {
          const next = { ...prev };
          delete next[input.userId!];
          return next;
        });
      } else if (input.type === 'approve_bulk' && input.approvals && input.approvals.length > 0) {
        const byId = new Map(input.approvals.map((a) => [a.userId, a]));
        mutateDataset((curr) => ({
          ...curr,
          devotees: curr.devotees.map((d) => {
            const match = byId.get(d.userId);
            if (!match) return d;
            const center = dataset.centers.find((c) => c.id === match.centerId);
            const batch = dataset.batches.find((b) => b.id === match.batchId);
            return {
              ...d,
              centerId: match.centerId,
              centerName: center?.name ?? d.centerName,
              batchId: match.batchId,
              batchName: batch?.name ?? d.batchName,
              status: 'active',
              joinedOn: d.joinedOn || workspace.today,
            };
          }),
        }));
        setSelectedPendingIds({});
      } else if (input.type === 'guardian' && guardianTarget) {
        mutateDataset((curr) => ({
          ...curr,
          devotees: curr.devotees.map((d) => (d.userId === guardianTarget ? { ...d, guardianConfirmed: true } : d)),
        }));
        setGuardianName('');
        setGuardianContact('');
        setGuardianTarget('');
      } else if (input.type === 'suspend' && suspendTarget) {
        mutateDataset((curr) => ({
          ...curr,
          devotees: curr.devotees.map((d) => (d.userId === suspendTarget.userId ? { ...d, status: 'suspended' } : d)),
          staff: curr.staff.map((s) => (s.userId === suspendTarget.userId ? { ...s, status: 'suspended' } : s)),
        }));
        setSuspendTarget(null);
      } else if (input.type === 'reactivate' && reactivateTarget) {
        mutateDataset((curr) => ({
          ...curr,
          devotees: curr.devotees.map((d) => (d.userId === reactivateTarget.userId ? { ...d, status: 'active' } : d)),
          staff: curr.staff.map((s) => (s.userId === reactivateTarget.userId ? { ...s, status: 'active' } : s)),
        }));
        setReactivateTarget(null);
      }
    },
    async (input) => {
      if (input.type === 'approve' && input.userId) {
        const payload: Record<string, unknown> = {};
        if (input.centerId) payload.center_id = input.centerId;
        if (input.batchId) payload.batch_id = input.batchId;
        await staffActionRpc('approve', input.userId, payload);
        setSelectedPendingIds((prev) => {
          const next = { ...prev };
          delete next[input.userId!];
          return next;
        });
      } else if (input.type === 'approve_bulk' && input.approvals && input.approvals.length > 0) {
        for (const item of input.approvals) {
          await staffActionRpc('approve', item.userId, {
            center_id: item.centerId,
            batch_id: item.batchId,
          });
          setSelectedPendingIds((prev) => {
            const next = { ...prev };
            delete next[item.userId];
            return next;
          });
        }
      } else if (input.type === 'guardian' && guardianTarget) {
        await confirmGuardianRpc(guardianTarget, guardianName, guardianContact);
        setGuardianName('');
        setGuardianContact('');
        setGuardianTarget('');
      } else if (input.type === 'suspend' && suspendTarget) {
        await staffActionRpc('suspend', suspendTarget.userId);
        setSuspendTarget(null);
      } else if (input.type === 'reactivate' && reactivateTarget) {
        await staffReactivateRpc(reactivateTarget.userId);
        setReactivateTarget(null);
      }
      retry();
      return true;
    },
  );

  const pendingAccounts = livePending ?? dataset.devotees.filter((d) => d.status === 'pending');
  const suspendedAccounts = liveSuspended ?? dataset.devotees.filter((d) => d.status === 'suspended');

  const allowedCenters = useMemo(
    () =>
      staffRole === 'admin'
        ? dataset.centers
        : dataset.centers.filter((c) => !staffCenterId || c.id === staffCenterId),
    [staffRole, dataset.centers, staffCenterId],
  );

  const resolvePendingAssignment = (person: AdminDevoteeRow) => {
    const override = rowAssignments[person.userId];
    const centerId =
      override?.centerId ??
      (staffRole === 'in_charge' && staffCenterId ? staffCenterId : person.centerId || defaultCenterId);
    let batchId = '';
    if (override) {
      batchId = override.batchId;
    } else if (
      person.batchId &&
      (!centerId || dataset.batches.some((b) => b.id === person.batchId && b.centerId === centerId))
    ) {
      batchId = person.batchId;
    } else if (
      defaultBatchId &&
      (!centerId || dataset.batches.some((b) => b.id === defaultBatchId && b.centerId === centerId))
    ) {
      batchId = defaultBatchId;
    }
    return { centerId, batchId };
  };

  const eligiblePending = pendingAccounts
    .map((person) => {
      const { centerId, batchId } = resolvePendingAssignment(person);
      const blockedByGuardian = person.isUnder18 && !person.guardianConfirmed;
      return { person, centerId, batchId, eligible: !blockedByGuardian && Boolean(centerId && batchId) };
    })
    .filter((item) => item.eligible);

  const selectedEligible = eligiblePending.filter((item) => Boolean(selectedPendingIds[item.person.userId]));
  const allEligibleSelected = eligiblePending.length > 0 && selectedEligible.length === eligiblePending.length;

  return (
    <section className="stack" aria-labelledby="access-heading" data-testid="screen-access">
      <div className="page-header">
        <div>
          <h1 id="access-heading">Accounts</h1>
          <p className="muted">Create devotee accounts with a one-time temporary password, review pending approvals, and manage account access.</p>
        </div>
      </div>

      <CreateAccountPanel workspace={workspace} staffRole={staffRole} staffCenterId={staffCenterId} />

      <WriteStateBanner state={accessWrite.state} error={accessWrite.error} testIdPrefix="access-write" />

      <StatePanel
        status={readStatus}
        error={readError}
        lockedReason={lockedReason}
        retry={retry}
        emptyTitle="Accounts unavailable"
        emptyMessage="No pending approvals or staff records were found."
      >
        <div className="card stack">
          <div className="row-wrap" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <h2>Pending approvals ({pendingAccounts.length})</h2>
            {pendingAccounts.length > 0 && (
              <div className="row-wrap" style={{ alignItems: 'center' }}>
                <label className="row-wrap" style={{ alignItems: 'center', gap: '0.4rem' }}>
                  <input
                    type="checkbox"
                    data-testid="pending-select-all"
                    checked={allEligibleSelected}
                    disabled={eligiblePending.length === 0 || accessWrite.state === 'saving'}
                    onChange={(e) => {
                      if (e.target.checked) {
                        const next: Record<string, boolean> = {};
                        for (const item of eligiblePending) {
                          next[item.person.userId] = true;
                        }
                        setSelectedPendingIds(next);
                      } else {
                        setSelectedPendingIds({});
                      }
                    }}
                  />
                  <span>Select all eligible ({eligiblePending.length})</span>
                </label>
                <button
                  type="button"
                  className="btn-primary"
                  data-testid="pending-approve-selected"
                  disabled={selectedEligible.length === 0 || accessWrite.state === 'saving'}
                  onClick={() =>
                    void accessWrite.run({
                      type: 'approve_bulk',
                      approvals: selectedEligible.map((item) => ({
                        userId: item.person.userId,
                        centerId: item.centerId,
                        batchId: item.batchId,
                      })),
                    })
                  }
                >
                  Approve selected ({selectedEligible.length})
                </button>
              </div>
            )}
          </div>
          {pendingAccounts.length === 0 ? (
            <p className="muted">No pending accounts waiting for approval.</p>
          ) : (
            <div className="stack">
              <div className="card-subtle filter-bar" data-testid="pending-quick-assign-bar">
                <label className="field">
                  Default Center (quick-assign)
                  <select
                    data-testid="pending-default-center"
                    value={defaultCenterId}
                    disabled={staffRole === 'in_charge' && Boolean(staffCenterId)}
                    onChange={(e) => {
                      setDefaultCenterId(e.target.value);
                      setDefaultBatchId('');
                    }}
                  >
                    <option value="">Select center</option>
                    {allowedCenters.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  Default Batch (quick-assign)
                  <select
                    data-testid="pending-default-batch"
                    value={defaultBatchId}
                    onChange={(e) => setDefaultBatchId(e.target.value)}
                  >
                    <option value="">Select batch</option>
                    {dataset.batches
                      .filter((b) => !defaultCenterId || b.centerId === defaultCenterId)
                      .map((b) => (
                        <option key={b.id} value={b.id}>{b.name}</option>
                      ))}
                  </select>
                </label>
              </div>
              {pendingAccounts.map((person) => {
                const blockedByGuardian = person.isUnder18 && !person.guardianConfirmed;
                const { centerId: rowCenterId, batchId: rowBatchId } = resolvePendingAssignment(person);
                const rowReady = !blockedByGuardian && Boolean(rowCenterId && rowBatchId);
                return (
                  <article className="card-subtle row-wrap" style={{ justifyContent: 'space-between', alignItems: 'center' }} key={person.userId}>
                    <div className="row-wrap" style={{ alignItems: 'center', gap: '0.6rem' }}>
                      <input
                        type="checkbox"
                        aria-label={`Select ${person.displayName || person.email}`}
                        data-testid={`pending-select-${person.userId}`}
                        checked={Boolean(selectedPendingIds[person.userId]) && rowReady}
                        disabled={!rowReady || accessWrite.state === 'saving'}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setSelectedPendingIds((prev) => ({ ...prev, [person.userId]: checked }));
                        }}
                      />
                      <div>
                        <strong>{person.displayName}</strong> <span className="mono muted">({person.email})</span>
                        <p className="muted" style={{ margin: 0 }}>
                          {person.centerName || 'No center'} · {person.batchName || 'No batch'}
                          {person.isUnder18 ? (person.guardianConfirmed ? ' · Under 18 (guardian confirmed)' : ' · Under 18 (guardian confirmation required)') : ''}
                        </p>
                      </div>
                    </div>
                    <div className="row-wrap" style={{ alignItems: 'center' }}>
                      <select
                        aria-label={`Center for ${person.displayName || person.email}`}
                        data-testid={`pending-center-${person.userId}`}
                        value={rowCenterId}
                        disabled={(staffRole === 'in_charge' && Boolean(staffCenterId)) || accessWrite.state === 'saving'}
                        onChange={(e) => {
                          const nextCenterId = e.target.value;
                          setRowAssignments((prev) => ({
                            ...prev,
                            [person.userId]: { centerId: nextCenterId, batchId: '' },
                          }));
                        }}
                      >
                        <option value="">Select center</option>
                        {allowedCenters.map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                      <select
                        aria-label={`Batch for ${person.displayName || person.email}`}
                        data-testid={`pending-batch-${person.userId}`}
                        value={rowBatchId}
                        disabled={!rowCenterId || accessWrite.state === 'saving'}
                        onChange={(e) => {
                          const nextBatchId = e.target.value;
                          setRowAssignments((prev) => ({
                            ...prev,
                            [person.userId]: { centerId: rowCenterId, batchId: nextBatchId },
                          }));
                        }}
                      >
                        <option value="">Select batch</option>
                        {dataset.batches
                          .filter((b) => b.centerId === rowCenterId)
                          .map((b) => (
                            <option key={b.id} value={b.id}>{b.name}</option>
                          ))}
                      </select>
                      {blockedByGuardian && (
                        <button type="button" data-testid={`confirm-guardian-${person.userId}`} onClick={() => setGuardianTarget(person.userId)}>
                          Confirm guardian
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-primary"
                        data-testid={`approve-${person.userId}`}
                        disabled={!rowReady || accessWrite.state === 'saving'}
                        onClick={() =>
                          void accessWrite.run({
                            type: 'approve',
                            userId: person.userId,
                            centerId: rowCenterId,
                            batchId: rowBatchId,
                          })
                        }
                      >
                        Approve
                      </button>
                      <RowActionMenu
                        label={`Actions for ${person.displayName || person.email}`}
                        testId={`account-row-menu-${person.userId}`}
                        actions={[
                          {
                            id: 'suspend',
                            label: 'Suspend account',
                            testId: `suspend-${person.userId}`,
                            danger: true,
                            onSelect: () => setSuspendTarget({ userId: person.userId, name: person.displayName, email: person.email, currentStatus: person.status }),
                          },
                        ]}
                      />
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {guardianTarget && (
            <form
              className="card-subtle filter-bar"
              data-testid="guardian-confirm-form"
              onSubmit={(e) => {
                e.preventDefault();
                void accessWrite.run({ type: 'guardian' });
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
              <button type="submit" className="btn-primary" data-testid="guardian-confirm-submit" disabled={accessWrite.state === 'saving'}>
                Save guardian confirmation
              </button>
              <button type="button" onClick={() => setGuardianTarget('')}>Cancel</button>
            </form>
          )}
        </div>

        {suspendedAccounts.length > 0 && (
          <div className="card stack">
            <h2>Suspended accounts ({suspendedAccounts.length})</h2>
            <div className="stack">
              {suspendedAccounts.map((person) => (
                <article className="card-subtle row-wrap" style={{ justifyContent: 'space-between' }} key={person.userId}>
                  <div>
                    <strong>{person.displayName}</strong> <span className="mono muted">({person.email})</span>
                    <p className="muted" style={{ margin: 0 }}>{person.centerName || 'No center'} · {person.batchName || 'No batch'}</p>
                  </div>
                  <RowActionMenu
                    label={`Actions for ${person.displayName || person.email}`}
                    testId={`suspended-row-menu-${person.userId}`}
                    actions={[
                      {
                        id: 'reactivate',
                        label: 'Reactivate account',
                        testId: `reactivate-${person.userId}`,
                        onSelect: () => setReactivateTarget({ userId: person.userId, name: person.displayName, email: person.email }),
                      },
                    ]}
                  />
                </article>
              ))}
            </div>
          </div>
        )}

        <div className="card stack">
          <h2>Staff directory</h2>
          {dataset.staff.length === 0 ? (
            <p className="muted">No staff accounts loaded.</p>
          ) : (
            <>
              <div className="table-wrap desktop-only-table">
                <table className="data-table" data-testid="staff-table">
                  <thead>
                    <tr>
                      <th>Staff member</th>
                      <th>Role</th>
                      <th>Center</th>
                      <th>Authenticator</th>
                      <th>Access until</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dataset.staff.map((member) => (
                      <tr key={member.userId}>
                        <td><strong>{member.fullName}</strong><br /><span className="mono muted">{member.email}</span></td>
                        <td>{member.role === 'admin' ? 'Admin' : 'In-charge'}</td>
                        <td>{member.centerName}</td>
                        <td>{member.totpEnrolled ? <span className="badge badge-ok">Enrolled</span> : <span className="badge badge-warn">Setup needed</span>}</td>
                        <td className="mono">{member.accessUntil ?? 'No expiry'}</td>
                        <td><AccountStatusBadge status={member.status} /></td>
                        <td>
                          <RowActionMenu
                            label={`Actions for ${member.fullName}`}
                            testId={`staff-row-menu-${member.userId}`}
                            actions={[
                              member.status === 'suspended'
                                ? {
                                    id: 'reactivate',
                                    label: 'Reactivate account',
                                    onSelect: () => setReactivateTarget({ userId: member.userId, name: member.fullName, email: member.email }),
                                  }
                                : {
                                    id: 'suspend',
                                    label: 'Suspend account',
                                    danger: true,
                                    onSelect: () => setSuspendTarget({ userId: member.userId, name: member.fullName, email: member.email, currentStatus: member.status }),
                                  },
                            ]}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mobile-list">
                {dataset.staff.map((member) => (
                  <article className="card-subtle stack" key={member.userId}>
                    <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                      <strong>{member.fullName}</strong>
                      <span className="badge badge-neutral">{member.role === 'admin' ? 'Admin' : 'In-charge'}</span>
                    </div>
                    <p className="mono muted" style={{ margin: 0 }}>{member.email}</p>
                    <p className="muted" style={{ margin: 0 }}>
                      {member.centerName} · Authenticator: {member.totpEnrolled ? 'Enrolled' : 'Setup needed'} · Access until: {member.accessUntil ?? 'No expiry'}
                    </p>
                    <RowActionMenu
                      label={`Actions for ${member.fullName}`}
                      testId={`staff-mobile-menu-${member.userId}`}
                      actions={[
                        member.status === 'suspended'
                          ? {
                              id: 'reactivate',
                              label: 'Reactivate account',
                              onSelect: () => setReactivateTarget({ userId: member.userId, name: member.fullName, email: member.email }),
                            }
                          : {
                              id: 'suspend',
                              label: 'Suspend account',
                              danger: true,
                              onSelect: () => setSuspendTarget({ userId: member.userId, name: member.fullName, email: member.email, currentStatus: member.status }),
                            },
                      ]}
                    />
                  </article>
                ))}
              </div>
            </>
          )}
        </div>
      </StatePanel>

      <ConfirmDialog
        open={Boolean(suspendTarget)}
        title="Confirm account suspension"
        summary={suspendTarget ? `Suspend ${suspendTarget.name} (${suspendTarget.email})?` : ''}
        changes={
          suspendTarget
            ? [
                `Account status changes from "${suspendTarget.currentStatus}" to "suspended".`,
                'User will be blocked from dashboard and daily card actions.',
                'Existing access ends cleanly.',
              ]
            : []
        }
        confirmLabel="Suspend account"
        testId="confirm-access-suspend"
        busy={accessWrite.state === 'saving'}
        onCancel={() => setSuspendTarget(null)}
        onConfirm={() => void accessWrite.run({ type: 'suspend' })}
      />

      <ConfirmDialog
        open={Boolean(reactivateTarget)}
        title="Confirm account reactivation"
        summary={reactivateTarget ? `Reactivate ${reactivateTarget.name} (${reactivateTarget.email})?` : ''}
        changes={[
          'Account status changes to "active".',
          'User regains access to their center and daily cards.',
        ]}
        confirmLabel="Reactivate account"
        danger={false}
        testId="confirm-access-reactivate"
        busy={accessWrite.state === 'saving'}
        onCancel={() => setReactivateTarget(null)}
        onConfirm={() => void accessWrite.run({ type: 'reactivate' })}
      />
    </section>
  );
}

function CentersAndBatchesPanel({
  workspace,
  staffRole = 'admin',
}: {
  workspace: AdminWorkspaceData;
  staffRole?: 'in_charge' | 'admin';
}) {
  const { dataset, previewMode, retry, mutateDataset } = workspace;
  const online = useOnlineStatus();

  const [newCenterName, setNewCenterName] = useState('');
  const [newBatchCenter, setNewBatchCenter] = useState('');
  const [newBatchName, setNewBatchName] = useState('');
  const [excludeAverages, setExcludeAverages] = useState(false);
  const [renameTarget, setRenameTarget] = useState<{ kind: 'center' | 'batch'; id: string; currentName: string } | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [fromBatchId, setFromBatchId] = useState('');
  const [toBatchId, setToBatchId] = useState('');
  const [migrateFromDate, setMigrateFromDate] = useState<DateString>('2026-12-28');
  const [migrateStatus, setMigrateStatus] = useState<string | null>(null);

  const orgWrite = useAdminWriteAction<{
    type: 'create_center' | 'create_batch' | 'rename_center' | 'rename_batch' | 'migrate_batch';
    targetId?: string;
    name?: string;
  }>(
    previewMode,
    online,
    (input) => {
      if (input.type === 'create_center' && newCenterName.trim()) {
        const id = `center-${Date.now()}`;
        mutateDataset((curr) => ({ ...curr, centers: [...curr.centers, { id, name: newCenterName.trim() }] }));
        setNewCenterName('');
      } else if (input.type === 'create_batch' && newBatchCenter && newBatchName.trim()) {
        const id = `batch-${Date.now()}`;
        mutateDataset((curr) => ({
          ...curr,
          batches: [...curr.batches, { id, centerId: newBatchCenter, name: newBatchName.trim(), excludeFromAverages: excludeAverages }],
        }));
        setNewBatchName('');
        setExcludeAverages(false);
      } else if (input.type === 'rename_center' && input.targetId && input.name?.trim()) {
        const nextName = input.name.trim();
        const cid = input.targetId;
        mutateDataset((curr) => ({
          ...curr,
          centers: curr.centers.map((c) => (c.id === cid ? { ...c, name: nextName } : c)),
          devotees: curr.devotees.map((d) => (d.centerId === cid ? { ...d, centerName: nextName } : d)),
          staff: curr.staff.map((s) => (s.centerId === cid ? { ...s, centerName: nextName } : s)),
          centerStats: curr.centerStats.map((cs) => (cs.centerId === cid ? { ...cs, centerName: nextName } : cs)),
          inactiveRows: curr.inactiveRows.map((ir) => (ir.centerId === cid ? { ...ir, centerName: nextName } : ir)),
        }));
        setRenameTarget(null);
        setRenameValue('');
      } else if (input.type === 'rename_batch' && input.targetId && input.name?.trim()) {
        const nextName = input.name.trim();
        const bid = input.targetId;
        mutateDataset((curr) => ({
          ...curr,
          batches: curr.batches.map((b) => (b.id === bid ? { ...b, name: nextName } : b)),
          devotees: curr.devotees.map((d) => (d.batchId === bid ? { ...d, batchName: nextName } : d)),
          scoringRules: curr.scoringRules.map((sr) => (sr.batchId === bid ? { ...sr, batchName: nextName } : sr)),
          inactiveRows: curr.inactiveRows.map((ir) => (ir.batchId === bid ? { ...ir, batchName: nextName } : ir)),
        }));
        setRenameTarget(null);
        setRenameValue('');
      } else if (input.type === 'migrate_batch' && fromBatchId && toBatchId) {
        const toBatch = dataset.batches.find((b) => b.id === toBatchId);
        let moved = 0;
        mutateDataset((curr) => ({
          ...curr,
          devotees: curr.devotees.map((d) => {
            if (d.batchId !== fromBatchId) return d;
            moved += 1;
            return { ...d, batchId: toBatchId, batchName: toBatch?.name ?? d.batchName };
          }),
        }));
        setMigrateStatus(`Moved ${moved} member(s) effective ${migrateFromDate}.`);
      }
    },
    async (input) => {
      if (input.type === 'create_center' && newCenterName.trim()) {
        await adminCreateCenterOrBatchRpc({ kind: 'center', name: newCenterName });
        setNewCenterName('');
      } else if (input.type === 'create_batch' && newBatchCenter && newBatchName.trim()) {
        await adminCreateCenterOrBatchRpc({
          kind: 'batch',
          name: newBatchName,
          centerId: newBatchCenter,
          excludeFromAverages: excludeAverages,
        });
        setNewBatchName('');
        setExcludeAverages(false);
      } else if (input.type === 'rename_center' && input.targetId && input.name) {
        await adminRenameCenterRpc(input.targetId, input.name);
        setRenameTarget(null);
        setRenameValue('');
      } else if (input.type === 'rename_batch' && input.targetId && input.name) {
        await adminRenameBatchRpc(input.targetId, input.name);
        setRenameTarget(null);
        setRenameValue('');
      } else if (input.type === 'migrate_batch' && fromBatchId && toBatchId) {
        const res = await adminMigrateLegacyBatchRpc({ fromBatchId, toBatchId, fromDate: migrateFromDate });
        setMigrateStatus(`Moved ${res.migratedCount} member(s) effective ${migrateFromDate}.`);
      }
      retry();
      return true;
    },
  );

  if (staffRole !== 'admin') return null;

  return (
    <div className="stack" data-testid="centers-batches-panel">
      <WriteStateBanner state={orgWrite.state} error={orgWrite.error} testIdPrefix="org-write" />
      <div className="grid-two">
        <form
          className="card stack"
          onSubmit={(e) => {
            e.preventDefault();
            void orgWrite.run({ type: 'create_center' });
          }}
        >
          <h2>Create center</h2>
          <label className="field">
            Center name
            <input required minLength={2} maxLength={120} value={newCenterName} onChange={(e) => setNewCenterName(e.target.value)} placeholder="e.g. Bengaluru Center" />
          </label>
          <button type="submit" className="btn-primary" data-testid="create-center-submit" disabled={newCenterName.trim().length < 2 || orgWrite.state === 'saving'}>
            Create center
          </button>
        </form>

        <form
          className="card stack"
          onSubmit={(e) => {
            e.preventDefault();
            void orgWrite.run({ type: 'create_batch' });
          }}
        >
          <h2>Create batch</h2>
          <label className="field">
            Center
            <select value={newBatchCenter} onChange={(e) => setNewBatchCenter(e.target.value)} required>
              <option value="">Select center</option>
              {dataset.centers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="field">
            Batch name
            <input required minLength={2} maxLength={120} value={newBatchName} onChange={(e) => setNewBatchName(e.target.value)} placeholder="e.g. Youth Batch" />
          </label>
          <label className="checkbox-field">
            <input type="checkbox" checked={excludeAverages} onChange={(e) => setExcludeAverages(e.target.checked)} />
            Exclude from center averages (Sahadev / Sahadev Working only)
          </label>
          <button type="submit" className="btn-primary" data-testid="create-batch-submit" disabled={!newBatchCenter || newBatchName.trim().length < 2 || orgWrite.state === 'saving'}>
            Create batch
          </button>
        </form>
      </div>

      <div className="card stack" data-testid="org-rename-panel">
        <div>
          <h2>Rename centers &amp; batches</h2>
          <p className="muted" style={{ margin: 0 }}>
            Manage existing centers and batches in your organization.
          </p>
        </div>

        {renameTarget && (
          <form
            className="card-subtle filter-bar"
            data-testid="rename-org-form"
            onSubmit={(e) => {
              e.preventDefault();
              void orgWrite.run({
                type: renameTarget.kind === 'center' ? 'rename_center' : 'rename_batch',
                targetId: renameTarget.id,
                name: renameValue,
              });
            }}
          >
            <label className="field">
              New {renameTarget.kind} name (was &ldquo;{renameTarget.currentName}&rdquo;)
              <input
                type="text"
                data-testid="rename-org-input"
                required
                minLength={2}
                maxLength={80}
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
              />
            </label>
            <button
              type="submit"
              className="btn-primary"
              data-testid="rename-org-save"
              disabled={renameValue.trim().length < 2 || orgWrite.state === 'saving'}
            >
              {orgWrite.state === 'saving' ? 'Saving…' : 'Save name'}
            </button>
            <button
              type="button"
              data-testid="rename-org-cancel"
              onClick={() => {
                setRenameTarget(null);
                setRenameValue('');
              }}
            >
              Cancel
            </button>
          </form>
        )}

        <div className="grid-two">
          <div className="stack">
            <h3>Centers ({dataset.centers.length})</h3>
            {dataset.centers.length === 0 ? (
              <p className="muted">No centers configured.</p>
            ) : (
              <ul className="stack" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                {dataset.centers.map((center) => (
                  <li key={center.id} className="card-subtle row-wrap" style={{ justifyContent: 'space-between' }}>
                    <strong>{center.name}</strong>
                    <button
                      type="button"
                      data-testid={`rename-center-open-${center.id}`}
                      onClick={() => {
                        setRenameTarget({ kind: 'center', id: center.id, currentName: center.name });
                        setRenameValue(center.name);
                      }}
                    >
                      Rename
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="stack">
            <h3>Batches ({dataset.batches.length})</h3>
            {dataset.batches.length === 0 ? (
              <p className="muted">No batches configured.</p>
            ) : (
              <ul className="stack" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                {dataset.batches.map((batch) => {
                  const centerName = dataset.centers.find((c) => c.id === batch.centerId)?.name ?? 'Center';
                  return (
                    <li key={batch.id} className="card-subtle row-wrap" style={{ justifyContent: 'space-between' }}>
                      <div>
                        <strong>{batch.name}</strong>
                        <span className="muted" style={{ display: 'block' }}>
                          {centerName}{batch.excludeFromAverages ? ' · Excluded from averages' : ''}
                        </span>
                      </div>
                      <button
                        type="button"
                        data-testid={`rename-batch-open-${batch.id}`}
                        onClick={() => {
                          setRenameTarget({ kind: 'batch', id: batch.id, currentName: batch.name });
                          setRenameValue(batch.name);
                        }}
                      >
                        Rename
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>

      <form
        className="card stack"
        data-testid="migrate-legacy-batch-form"
        onSubmit={(e) => {
          e.preventDefault();
          void orgWrite.run({ type: 'migrate_batch' });
        }}
      >
        <div>
          <h2>Migrate batch members</h2>
          <p className="muted" style={{ margin: 0 }}>
            Move devotees from a legacy batch into one of the ten official batches within the same center.
          </p>
        </div>
        <div className="filter-bar">
          <label className="field">
            From batch
            <select data-testid="migrate-from-batch" value={fromBatchId} onChange={(e) => { setFromBatchId(e.target.value); setToBatchId(''); }} required>
              <option value="">Select source batch</option>
              {dataset.batches.map((b) => {
                const cname = dataset.centers.find((c) => c.id === b.centerId)?.name ?? '';
                return <option key={b.id} value={b.id}>{cname ? `${cname} — ${b.name}` : b.name}</option>;
              })}
            </select>
          </label>
          <label className="field">
            To batch (same center)
            <select data-testid="migrate-to-batch" value={toBatchId} onChange={(e) => setToBatchId(e.target.value)} required>
              <option value="">Select target batch</option>
              {dataset.batches
                .filter((b) => {
                  if (!fromBatchId) return true;
                  const src = dataset.batches.find((x) => x.id === fromBatchId);
                  return !src || (b.centerId === src.centerId && b.id !== fromBatchId);
                })
                .map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
            </select>
          </label>
          <label className="field">
            Effective from
            <input type="date" data-testid="migrate-from-date" value={migrateFromDate} onChange={(e) => setMigrateFromDate(e.target.value as DateString)} required />
          </label>
          <button
            type="submit"
            className="btn-primary"
            data-testid="migrate-batch-submit"
            disabled={!fromBatchId || !toBatchId || fromBatchId === toBatchId || orgWrite.state === 'saving'}
          >
            {orgWrite.state === 'saving' ? 'Migrating…' : 'Migrate members'}
          </button>
        </div>
        {migrateStatus && <p className="muted" role="status" data-testid="migrate-batch-status">{migrateStatus}</p>}
      </form>
    </div>
  );
}

export function ScoringRulesScreen({
  workspace,
  staffRole = 'admin',
}: {
  workspace: AdminWorkspaceData;
  staffRole?: 'in_charge' | 'admin';
}) {
  const { readStatus, readError, lockedReason, retry, dataset, previewMode } = workspace;
  const online = useOnlineStatus();

  const [rescoreBatch, setRescoreBatch] = useState('');
  const [rescoreFrom, setRescoreFrom] = useState<DateString>('2026-01-01');
  const [rescoreTo, setRescoreTo] = useState<DateString>(workspace.today);
  const [previewResult, setPreviewResult] = useState<RescorePreviewResult | null>(null);
  const [appliedRun, setAppliedRun] = useState<RescoreApplyResult | null>(null);
  const [rollbackRunId, setRollbackRunId] = useState('');
  const [confirmRescore, setConfirmRescore] = useState(false);
  const [confirmRollback, setConfirmRollback] = useState(false);

  const previewHook = useAdminWriteAction<void>(
    previewMode,
    online,
    () => {
      const batch = dataset.batches.find((b) => b.id === rescoreBatch);
      if (!batch) return;
      const totalCards = dataset.devotees
        .filter((d) => d.batchId === batch.id)
        .reduce((sum, d) => sum + (dataset.cardsByUser[d.userId]?.filter((c) => c.cardDate >= rescoreFrom && c.cardDate <= rescoreTo).length ?? 0), 0);
      setPreviewResult({ batchId: batch.id, fromDate: rescoreFrom, toDate: rescoreTo, totalCards, changedCount: 0, sample: [] });
    },
    async () => {
      const res = await previewRescoreRpc(rescoreBatch, rescoreFrom, rescoreTo);
      setPreviewResult(res);
      return true;
    },
  );

  const applyHook = useAdminWriteAction<void>(
    previewMode,
    online,
    () => {
      setAppliedRun({
        runId: `preview-run-${Date.now()}`,
        batchId: rescoreBatch,
        fromDate: rescoreFrom,
        toDate: rescoreTo,
        affectedCount: previewResult?.totalCards ?? 0,
        status: 'applied',
      });
      setConfirmRescore(false);
    },
    async () => {
      const res = await applyRescoreRpc(rescoreBatch, rescoreFrom, rescoreTo);
      setAppliedRun(res);
      setRollbackRunId(res.runId);
      setConfirmRescore(false);
      retry();
      return true;
    },
  );

  const rollbackHook = useAdminWriteAction<string>(
    previewMode,
    online,
    () => {
      setAppliedRun(null);
      setConfirmRollback(false);
    },
    async (runId) => {
      await rollbackRescoreRpc(runId);
      setAppliedRun((curr) => (curr && curr.runId === runId ? { ...curr, status: 'rolled_back' } : curr));
      setConfirmRollback(false);
      retry();
      return true;
    },
  );

  const selectedBatchName = dataset.batches.find((b) => b.id === rescoreBatch)?.name ?? rescoreBatch;

  return (
    <section className="stack" aria-labelledby="scoring-heading" data-testid="screen-scoring">
      <div className="page-header">
        <div>
          <h1 id="scoring-heading">Scoring rules</h1>
          <p className="muted">Effective-dated per-batch scoring rules. Past cards only change when an admin previews and applies a re-score.</p>
        </div>
        <span className="badge badge-warn">Provisional</span>
      </div>

      <BlockedBanner area="scoring" testId="scoring-rules-blocked" />
      <WriteStateBanner state={previewHook.state} error={previewHook.error} testIdPrefix="rescore-preview-write" />
      <WriteStateBanner state={applyHook.state} error={applyHook.error} testIdPrefix="rescore-write" />
      <WriteStateBanner state={rollbackHook.state} error={rollbackHook.error} testIdPrefix="rescore-rollback-write" />

      <StatePanel
        status={readStatus}
        error={readError}
        lockedReason={lockedReason}
        retry={retry}
        emptyTitle="No scoring rules loaded"
        emptyMessage="Batch scoring rules will appear here once configured."
      >
        <div className="card stack">
          <h2>Configured batch rules</h2>
          {dataset.scoringRules.length === 0 ? (
            <p className="muted">No score rules present.</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table" data-testid="scoring-rules-table">
                <thead>
                  <tr>
                    <th>Batch</th>
                    <th>Effective from</th>
                    <th>Required fields</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {dataset.scoringRules.map((rule) => (
                    <tr key={rule.id}>
                      <td><strong>{rule.batchName}</strong></td>
                      <td className="mono">{rule.effectiveFrom}</td>
                      <td className="mono">{rule.requiredFields.join(', ') || '—'}</td>
                      <td>
                        <span className="badge badge-warn">{rule.isTestOnly ? 'Provisional' : 'Active'}</span>
                        <p className="muted" style={{ margin: 0 }}>{rule.blockedReason}</p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {staffRole === 'admin' && (
          <div className="card stack" data-testid="rescore-panel">
            <h2>Re-score preview, apply &amp; rollback (admin only)</h2>
            <p className="muted">Back-dated rules never change past cards automatically until an admin previews and confirms a re-score.</p>
            <div className="filter-bar">
              <label className="field">
                Batch
                <select data-testid="rescore-batch" value={rescoreBatch} onChange={(e) => { setRescoreBatch(e.target.value); setPreviewResult(null); }}>
                  <option value="">Select batch</option>
                  {dataset.batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </label>
              <label className="field">
                From date
                <input type="date" value={rescoreFrom} onChange={(e) => setRescoreFrom(e.target.value as DateString)} />
              </label>
              <label className="field">
                To date
                <input type="date" value={rescoreTo} onChange={(e) => setRescoreTo(e.target.value as DateString)} />
              </label>
              <button
                type="button"
                data-testid="rescore-preview-btn"
                disabled={!rescoreBatch || previewHook.state === 'saving'}
                onClick={() => void previewHook.run()}
              >
                {previewHook.state === 'saving' ? 'Previewing…' : 'Preview re-score'}
              </button>
            </div>

            {previewResult && (
              <div className="card-subtle row-wrap" style={{ justifyContent: 'space-between' }} data-testid="rescore-preview-result">
                <div>
                  <strong>Preview for {selectedBatchName}</strong>
                  <p className="muted" style={{ margin: 0 }}>
                    Date range {previewResult.fromDate} to {previewResult.toDate} · {previewResult.totalCards} cards in range · {previewResult.changedCount} would change.
                  </p>
                </div>
                <button type="button" className="btn-danger" data-testid="rescore-apply-btn" onClick={() => setConfirmRescore(true)}>
                  Apply re-score
                </button>
              </div>
            )}

            {appliedRun && (
              <div className="banner banner-ok row-wrap" style={{ justifyContent: 'space-between' }} data-testid="rescore-applied-banner">
                <div>
                  <strong>Re-score run {appliedRun.status}</strong>
                  <p className="mono muted" style={{ margin: 0 }}>Run ID: {appliedRun.runId} · Affected cards: {appliedRun.affectedCount}</p>
                </div>
                {appliedRun.status !== 'rolled_back' && (
                  <button type="button" className="btn-danger" data-testid="rescore-rollback-btn" onClick={() => { setRollbackRunId(appliedRun.runId); setConfirmRollback(true); }}>
                    Rollback this run
                  </button>
                )}
              </div>
            )}

            <div className="filter-bar">
              <label className="field">
                Rollback existing re-score run ID
                <input
                  type="text"
                  data-testid="rescore-rollback-input"
                  value={rollbackRunId}
                  onChange={(e) => setRollbackRunId(e.target.value)}
                  placeholder="Paste run UUID…"
                />
              </label>
              <button
                type="button"
                className="btn-danger"
                data-testid="rescore-rollback-submit"
                disabled={!rollbackRunId.trim() || rollbackHook.state === 'saving'}
                onClick={() => setConfirmRollback(true)}
              >
                Rollback run
              </button>
            </div>
          </div>
        )}
      </StatePanel>

      <ConfirmDialog
        open={confirmRescore}
        title="Confirm batch re-score"
        summary={previewResult ? `Apply re-score for ${selectedBatchName} from ${previewResult.fromDate} to ${previewResult.toDate}?` : ''}
        changes={
          previewResult
            ? [
                `${previewResult.totalCards} card(s) in range will be evaluated (${previewResult.changedCount} changes).`,
                'Previous scores are archived so the run can be rolled back if needed.',
                'This operation is written to the append-only audit log.',
              ]
            : []
        }
        confirmLabel="Confirm re-score"
        testId="confirm-rescore-dialog"
        busy={applyHook.state === 'saving'}
        onCancel={() => setConfirmRescore(false)}
        onConfirm={() => void applyHook.run()}
      />

      <ConfirmDialog
        open={confirmRollback}
        title="Confirm re-score rollback"
        summary={`Restore previous card scores from re-score run ${rollbackRunId}?`}
        changes={[
          'Cards modified by this re-score run will be restored to their prior scores.',
          'The rollback action will be recorded in the audit log.',
        ]}
        confirmLabel="Rollback re-score"
        testId="confirm-rollback-dialog"
        busy={rollbackHook.state === 'saving'}
        onCancel={() => setConfirmRollback(false)}
        onConfirm={() => void rollbackHook.run(rollbackRunId.trim())}
      />
    </section>
  );
}

export function AuditLogScreen({ workspace }: { workspace: AdminWorkspaceData }) {
  const { readStatus, readError, lockedReason, retry, dataset } = workspace;
  const [actionFilter, setActionFilter] = useState('all');
  const [search, setSearch] = useState('');

  const actions = useMemo(() => Array.from(new Set(dataset.auditLog.map((row) => row.action))), [dataset.auditLog]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dataset.auditLog.filter((row) => {
      if (actionFilter !== 'all' && row.action !== actionFilter) return false;
      if (
        q
        && !row.actorLabel.toLowerCase().includes(q)
        && !row.targetLabel.toLowerCase().includes(q)
        && !row.action.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [dataset.auditLog, actionFilter, search]);

  return (
    <section className="stack" aria-labelledby="audit-heading" data-testid="screen-audit">
      <div className="page-header">
        <div>
          <h1 id="audit-heading">Audit log</h1>
          <p className="muted">Append-only staff action ledger. Updates and deletes are prevented at database level.</p>
        </div>
        <span className="badge badge-ok">Append-only</span>
      </div>

      <div className="card filter-bar">
        <label className="field">
          Search actor, action, or target
          <input type="search" data-testid="audit-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search…" />
        </label>
        <label className="field">
          Action type
          <select data-testid="audit-filter-action" value={actionFilter} onChange={(e) => setActionFilter(e.target.value)}>
            <option value="all">All actions</option>
            {actions.map((action) => <option key={action} value={action}>{action}</option>)}
          </select>
        </label>
      </div>

      <StatePanel
        status={readStatus}
        error={readError}
        lockedReason={lockedReason}
        retry={retry}
        emptyTitle="No audit events loaded"
        emptyMessage="No audit log entries match your center scope yet."
      >
        {filtered.length === 0 ? (
          <div className="card-subtle"><p>No audit log entries match your filter.</p></div>
        ) : (
          <div className="card stack">
            <div className="table-wrap desktop-only-table">
              <table className="data-table" data-testid="audit-table">
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Actor</th>
                    <th>Action</th>
                    <th>Target</th>
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((row) => (
                    <tr key={row.id}>
                      <td className="mono">{formatDashboardDateTime(row.createdAt)}</td>
                      <td className="mono">{row.actorLabel}</td>
                      <td><span className="badge badge-neutral">{row.action}</span></td>
                      <td className="mono">{row.targetLabel}</td>
                      <td className="mono">{row.detailSummary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mobile-list">
              {filtered.map((row) => (
                <article className="card-subtle stack" key={row.id}>
                  <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                    <span className="badge badge-neutral">{row.action}</span>
                    <span className="mono muted">{formatDashboardDateTime(row.createdAt)}</span>
                  </div>
                  <p className="mono" style={{ margin: 0 }}>Actor: {row.actorLabel}</p>
                  <p className="mono muted" style={{ margin: 0 }}>Target: {row.targetLabel} · {row.detailSummary}</p>
                </article>
              ))}
            </div>
          </div>
        )}
      </StatePanel>
    </section>
  );
}

export function SettingsSupportScreen({
  workspace,
  staffRole = 'admin',
  onSelectDevotee,
}: {
  workspace: AdminWorkspaceData;
  staffRole?: 'in_charge' | 'admin';
  onSelectDevotee: (userId: string) => void;
}) {
  const { dataset, previewMode, onlineStatus = true, retry, mutateDataset } = {
    ...workspace,
    onlineStatus: useOnlineStatus(),
  };

  const [supportLookup, setSupportLookup] = useState('');
  const [liveSupportMatches, setLiveSupportMatches] = useState<AdminDevoteeRow[] | null>(null);
  const [maintenanceMessage, setMaintenanceMessage] = useState(dataset.runtimeConfig.maintenanceMessage);
  const [pauseReminders, setPauseReminders] = useState(dataset.runtimeConfig.pauseReminders);
  const [pauseAnnouncements, setPauseAnnouncements] = useState(dataset.runtimeConfig.pauseAnnouncements);
  const [pauseSignup, setPauseSignup] = useState(dataset.runtimeConfig.pauseSignup);
  const [minAndroidVersion, setMinAndroidVersion] = useState(dataset.runtimeConfig.minAndroidVersion);
  const [minAndroidCode, setMinAndroidCode] = useState(String(dataset.runtimeConfig.minAndroidCode));
  const [apkDownloadUrl, setApkDownloadUrl] = useState(dataset.runtimeConfig.apkDownloadUrl);

  useEffect(() => {
    setMaintenanceMessage(dataset.runtimeConfig.maintenanceMessage);
    setPauseReminders(dataset.runtimeConfig.pauseReminders);
    setPauseAnnouncements(dataset.runtimeConfig.pauseAnnouncements);
    setPauseSignup(dataset.runtimeConfig.pauseSignup);
    setMinAndroidVersion(dataset.runtimeConfig.minAndroidVersion);
    setMinAndroidCode(String(dataset.runtimeConfig.minAndroidCode));
    setApkDownloadUrl(dataset.runtimeConfig.apkDownloadUrl);
  }, [dataset.runtimeConfig]);

  useEffect(() => {
    const q = supportLookup.trim();
    if (!q || previewMode || !onlineStatus) {
      setLiveSupportMatches(null);
      return undefined;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      void fetchStaffDevoteesPageRpc({ search: q, limit: 10, offset: 0, today: workspace.today })
        .then((res) => {
          if (active) setLiveSupportMatches(res.rows);
        })
        .catch(() => undefined);
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [supportLookup, previewMode, onlineStatus, workspace.today]);

  const supportMatches = useMemo(() => {
    const q = supportLookup.trim().toLowerCase();
    if (!q) return [];
    if (liveSupportMatches) return liveSupportMatches.slice(0, 10);
    return dataset.devotees.filter(
      (d) =>
        (d.supportCode && d.supportCode.toLowerCase().includes(q))
        || d.userId.toLowerCase().startsWith(q)
        || d.email.toLowerCase().includes(q)
        || d.displayName.toLowerCase().includes(q),
    ).slice(0, 10);
  }, [supportLookup, liveSupportMatches, dataset.devotees]);

  const configWrite = useAdminWriteAction<void>(
    previewMode,
    onlineStatus,
    () => {
      mutateDataset((curr) => ({
        ...curr,
        runtimeConfig: {
          maintenanceMessage: maintenanceMessage.trim(),
          pauseReminders,
          pauseAnnouncements,
          pauseSignup,
          minAndroidVersion: minAndroidVersion.trim() || '1.0.0',
          minAndroidCode: Math.max(1, Number(minAndroidCode) || 1),
          apkDownloadUrl: apkDownloadUrl.trim(),
        },
      }));
    },
    async () => {
      const updated = await adminSetAppConfigRpc({
        maintenanceMessage: maintenanceMessage.trim(),
        pauseReminders,
        pauseAnnouncements,
        pauseSignup,
        minAndroidVersion: minAndroidVersion.trim() || '1.0.0',
        minAndroidCode: Math.max(1, Number(minAndroidCode) || 1),
        apkDownloadUrl: apkDownloadUrl.trim(),
      });
      mutateDataset((curr) => ({ ...curr, runtimeConfig: updated }));
      retry();
      return true;
    },
  );

  return (
    <section className="stack" aria-labelledby="settings-heading" data-testid="screen-settings">
      <div className="page-header">
        <div>
          <h1 id="settings-heading">Settings</h1>
          <p className="muted">Centers and batches, support code lookup, safety switches, and build details.</p>
        </div>
        <span className="badge badge-warn" data-testid="scores-being-confirmed-badge">Being confirmed</span>
      </div>

      <CentersAndBatchesPanel workspace={workspace} staffRole={staffRole} />

      <div className="card stack" data-testid="support-lookup-card">
        <h2>Support code lookup</h2>
        <p className="muted" style={{ margin: 0 }}>
          Ask the devotee for the short support code shown in their app Settings screen, then enter it below to open their profile.
        </p>
        <label className="field">
          Support code, email, or name
          <input
            type="search"
            data-testid="support-code-input"
            value={supportLookup}
            onChange={(e) => setSupportLookup(e.target.value)}
            placeholder="e.g. 30000001"
          />
        </label>
        {supportLookup.trim() && (
          supportMatches.length === 0 ? (
            <p className="muted" data-testid="support-code-empty">No matching devotee found in your staff scope.</p>
          ) : (
            <ul className="stack" style={{ listStyle: 'none', padding: 0, margin: 0 }} data-testid="support-code-results">
              {supportMatches.map((person) => (
                <li key={person.userId} className="card-subtle row-wrap" style={{ justifyContent: 'space-between' }}>
                  <div>
                    <strong>{person.displayName}</strong> <span className="mono badge badge-neutral">{person.supportCode ?? person.userId.replace(/-/g, '').slice(0, 8).toUpperCase()}</span>
                    <p className="muted" style={{ margin: 0 }}>{person.email} · {person.centerName || 'Unassigned'}</p>
                  </div>
                  <button type="button" onClick={() => onSelectDevotee(person.userId)}>Open profile</button>
                </li>
              ))}
            </ul>
          )
        )}
      </div>

      {staffRole === 'admin' && (
        <form
          className="card stack"
          data-testid="runtime-config-form"
          onSubmit={(e) => {
            e.preventDefault();
            void configWrite.run();
          }}
        >
          <h2>App runtime switches &amp; maintenance notice (admin only)</h2>
          <WriteStateBanner state={configWrite.state} error={configWrite.error} testIdPrefix="runtime-config-write" />

          <label className="field">
            Maintenance banner message (leave blank to clear)
            <textarea
              data-testid="config-maintenance-message"
              value={maintenanceMessage}
              maxLength={500}
              onChange={(e) => setMaintenanceMessage(e.target.value)}
              placeholder="Optional notice shown to mobile and dashboard users…"
            />
          </label>

          <div className="stack">
            <label className="checkbox-field">
              <input
                type="checkbox"
                data-testid="config-pause-reminders"
                checked={pauseReminders}
                onChange={(e) => setPauseReminders(e.target.checked)}
              />
              Pause scheduled evening reminder pushes
            </label>
            <label className="checkbox-field">
              <input
                type="checkbox"
                data-testid="config-pause-announcements"
                checked={pauseAnnouncements}
                onChange={(e) => setPauseAnnouncements(e.target.checked)}
              />
              Pause announcement push notifications
            </label>
            <label className="checkbox-field">
              <input
                type="checkbox"
                data-testid="config-pause-signup"
                checked={pauseSignup}
                onChange={(e) => setPauseSignup(e.target.checked)}
              />
              Pause new public email sign-ups
            </label>
          </div>

          <div className="filter-bar">
            <label className="field">
              Minimum Android version name
              <input
                type="text"
                data-testid="config-min-version"
                value={minAndroidVersion}
                onChange={(e) => setMinAndroidVersion(e.target.value)}
                placeholder="1.0.0"
              />
            </label>
            <label className="field">
              Minimum Android version code
              <input
                type="number"
                min={1}
                data-testid="config-min-code"
                value={minAndroidCode}
                onChange={(e) => setMinAndroidCode(e.target.value)}
              />
            </label>
            <label className="field">
              APK download URL (https://)
              <input
                type="url"
                data-testid="config-apk-url"
                value={apkDownloadUrl}
                onChange={(e) => setApkDownloadUrl(e.target.value)}
                placeholder="https://…"
              />
            </label>
          </div>

          <div className="row-wrap">
            <button type="submit" className="btn-primary" data-testid="config-save-btn" disabled={configWrite.state === 'saving'}>
              {configWrite.state === 'saving' ? 'Saving settings…' : 'Save runtime settings'}
            </button>
          </div>
        </form>
      )}

      <div className="card stack" data-testid="admin-known-limits">
        <h2>About this dashboard</h2>
        <p className="muted" data-testid="settings-version-info" style={{ margin: 0 }}>
          Version: {appBuildInfo.version} · Build commit: <code className="mono">{appBuildInfo.commit}</code> ·{' '}
          <a href="/version.json" target="_blank" rel="noopener noreferrer">version.json</a>
        </p>
        <ul style={{ margin: 0, paddingLeft: '1.25rem' }}>
          <li>Wake times and chanting rounds are recorded while marks are being confirmed.</li>
          <li>Syllabus tracking and media uploads are hidden.</li>
          <li>Announcements support plain text and https:// links only.</li>
          <li>English interface only; no devotee data is stored offline in this browser.</li>
        </ul>
      </div>
    </section>
  );
}
