import { useMemo, useState } from 'react';
import { toCsv, type DateString } from '@sadhana/shared';
import { BlockedBanner } from '../ui/BlockedBanner';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { StatePanel, WriteStateBanner } from '../ui/StatePanel';
import {
  formatIstDateTime,
  useAdminWriteAction,
  useOnlineStatus,
  type AdminDevoteeRow,
  type AdminWorkspaceData,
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
    return (inactive.data ?? [])
      .map((item) => dataset.devotees.find((d) => d.userId === item.userId))
      .filter((d): d is AdminDevoteeRow => Boolean(d))
      .filter((d) => (centerFilter === 'all' ? true : d.centerId === centerFilter))
      .filter((d) => (!q ? true : d.displayName.toLowerCase().includes(q) || d.email.toLowerCase().includes(q)));
  }, [inactive.data, dataset.devotees, centerFilter, search]);

  const exportHook = useAdminWriteAction<{ csv: string }>(previewMode, online, ({ csv }) => {
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `sadhana-inactive-${workspace.today}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  });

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
          disabled={rows.length === 0}
          onClick={() => {
            const csv = toCsv(
              rows.map((r) => ({
                Name: r.displayName,
                Email: r.email,
                Center: r.centerName,
                JoinedOn: r.joinedOn,
                LastActivity: r.lastActivityDate ?? 'None yet',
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
        <p>Kept private and neutral for gentle pastoral outreach. Do not share publicly, rank, or publish inactive names.</p>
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
        emptyMessage="No devotees are currently over 7 days inactive, or data hooks are awaiting wiring."
      >
        {rows.length === 0 ? (
          <div className="card-subtle" data-testid="inactive-empty-list">
            <p>No devotees currently match the 7-day inactive threshold.</p>
          </div>
        ) : (
          <>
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
                      <td className="mono">{row.lastActivityDate ?? 'No card yet'}</td>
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
                  <p className="muted" style={{ margin: 0 }}>Joined {row.joinedOn} · Last card: {row.lastActivityDate ?? 'No card yet'}</p>
                  <button type="button" onClick={() => onSelectDevotee(row.userId)}>Open profile</button>
                </article>
              ))}
            </div>
            </div>
          </>
        )}
      </StatePanel>
    </section>
  );
}

export function AccessScreen({ workspace }: { workspace: AdminWorkspaceData }) {
  const { readStatus, readError, lockedReason, retry, dataset, previewMode, mutateDataset } = workspace;
  const online = useOnlineStatus();

  const [guardianTarget, setGuardianTarget] = useState<string>('');
  const [guardianName, setGuardianName] = useState('');
  const [guardianContact, setGuardianContact] = useState('');

  const [newCenterName, setNewCenterName] = useState('');
  const [newBatchCenter, setNewBatchCenter] = useState('');
  const [newBatchName, setNewBatchName] = useState('');
  const [excludeAverages, setExcludeAverages] = useState(false);

  const [suspendTarget, setSuspendTarget] = useState<{ userId: string; name: string; email: string; currentStatus: string } | null>(null);

  const accessWrite = useAdminWriteAction<{
    type: 'approve' | 'guardian' | 'suspend' | 'create_center' | 'create_batch';
    userId?: string;
  }>(previewMode, online, (input) => {
    if (input.type === 'approve' && input.userId) {
      mutateDataset((curr) => ({
        ...curr,
        devotees: curr.devotees.map((d) => (d.userId === input.userId ? { ...d, status: 'active', joinedOn: workspace.today } : d)),
        auditLog: [
          {
            id: `audit-${Date.now()}`,
            createdAt: new Date().toISOString(),
            actorLabel: 'staff@sadhana',
            action: 'approve',
            targetLabel: input.userId!,
            detailSummary: 'status -> active',
          },
          ...curr.auditLog,
        ],
      }));
    } else if (input.type === 'guardian' && guardianTarget) {
      mutateDataset((curr) => ({
        ...curr,
        devotees: curr.devotees.map((d) => (d.userId === guardianTarget ? { ...d, guardianConfirmed: true } : d)),
        auditLog: [
          {
            id: `audit-${Date.now()}`,
            createdAt: new Date().toISOString(),
            actorLabel: 'staff@sadhana',
            action: 'confirm_guardian',
            targetLabel: guardianTarget,
            detailSummary: 'guardian_confirmed=true',
          },
          ...curr.auditLog,
        ],
      }));
      setGuardianName('');
      setGuardianContact('');
      setGuardianTarget('');
    } else if (input.type === 'suspend' && suspendTarget) {
      mutateDataset((curr) => ({
        ...curr,
        devotees: curr.devotees.map((d) => (d.userId === suspendTarget.userId ? { ...d, status: 'suspended' } : d)),
        staff: curr.staff.map((s) => (s.userId === suspendTarget.userId ? { ...s, status: 'suspended' } : s)),
        auditLog: [
          {
            id: `audit-${Date.now()}`,
            createdAt: new Date().toISOString(),
            actorLabel: 'staff@sadhana',
            action: 'suspend',
            targetLabel: suspendTarget.email,
            detailSummary: 'status -> suspended',
          },
          ...curr.auditLog,
        ],
      }));
      setSuspendTarget(null);
    } else if (input.type === 'create_center' && newCenterName.trim()) {
      const id = `center-${Date.now()}`;
      mutateDataset((curr) => ({
        ...curr,
        centers: [...curr.centers, { id, name: newCenterName.trim() }],
      }));
      setNewCenterName('');
    } else if (input.type === 'create_batch' && newBatchCenter && newBatchName.trim()) {
      const id = `batch-${Date.now()}`;
      mutateDataset((curr) => ({
        ...curr,
        batches: [...curr.batches, { id, centerId: newBatchCenter, name: newBatchName.trim(), excludeFromAverages: excludeAverages }],
      }));
      setNewBatchName('');
      setExcludeAverages(false);
    }
  });

  const pendingAccounts = dataset.devotees.filter((d) => d.status === 'pending');

  return (
    <section className="stack" aria-labelledby="access-heading" data-testid="screen-access">
      <div className="page-header">
        <div>
          <h1 id="access-heading">Access &amp; governance</h1>
          <p className="muted">Pending approvals, guardian consent verification, staff roles, TOTP aal2 status, centers, and batches.</p>
        </div>
      </div>

      <WriteStateBanner state={accessWrite.state} error={accessWrite.error} testIdPrefix="access-write" />

      <StatePanel
        status={readStatus}
        error={readError}
        lockedReason={lockedReason}
        retry={retry}
        emptyTitle="Access directory unavailable"
        emptyMessage="Staff and pending approval records require connected staff data hooks."
      >
        <div className="card stack">
          <h2>Pending approvals ({pendingAccounts.length})</h2>
          {pendingAccounts.length === 0 ? (
            <p className="muted">No pending accounts waiting for approval.</p>
          ) : (
            <div className="stack">
              {pendingAccounts.map((person) => {
                const blockedByGuardian = person.isUnder18 && !person.guardianConfirmed;
                return (
                  <article className="card-subtle row-wrap" style={{ justifyContent: 'space-between' }} key={person.userId}>
                    <div>
                      <strong>{person.displayName}</strong> <span className="mono muted">({person.email})</span>
                      <p className="muted">
                        {person.centerName || 'No center'} · {person.batchName || 'No batch'}
                        {person.isUnder18 ? (person.guardianConfirmed ? ' · Under 18 (guardian confirmed)' : ' · Under 18 (guardian confirmation required)') : ''}
                      </p>
                    </div>
                    <div className="row-wrap">
                      {blockedByGuardian && (
                        <button type="button" data-testid={`confirm-guardian-${person.userId}`} onClick={() => setGuardianTarget(person.userId)}>
                          Confirm guardian
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-primary"
                        data-testid={`approve-${person.userId}`}
                        disabled={blockedByGuardian}
                        onClick={() => void accessWrite.run({ type: 'approve', userId: person.userId })}
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        className="btn-danger"
                        data-testid={`suspend-${person.userId}`}
                        onClick={() => setSuspendTarget({ userId: person.userId, name: person.displayName, email: person.email, currentStatus: person.status })}
                      >
                        Suspend
                      </button>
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
              <button type="submit" className="btn-primary" data-testid="guardian-confirm-submit">Save guardian confirmation</button>
              <button type="button" onClick={() => setGuardianTarget('')}>Cancel</button>
            </form>
          )}
        </div>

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
                      <th>TOTP (aal2)</th>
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
                        <td>{member.totpEnrolled ? <span className="badge badge-ok">Enrolled</span> : <span className="badge badge-warn">Missing</span>}</td>
                        <td className="mono">{member.accessUntil ?? 'No expiry'}</td>
                        <td><span className="badge badge-neutral">{member.status}</span></td>
                        <td>
                          <button
                            type="button"
                            className="btn-danger"
                            disabled={member.status === 'suspended'}
                            onClick={() => setSuspendTarget({ userId: member.userId, name: member.fullName, email: member.email, currentStatus: member.status })}
                          >
                            Suspend
                          </button>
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
                    <p className="muted" style={{ margin: 0 }}>{member.centerName} · TOTP: {member.totpEnrolled ? 'Enrolled' : 'Missing'} · Access until: {member.accessUntil ?? 'No expiry'}</p>
                    <button
                      type="button"
                      className="btn-danger"
                      disabled={member.status === 'suspended'}
                      onClick={() => setSuspendTarget({ userId: member.userId, name: member.fullName, email: member.email, currentStatus: member.status })}
                    >
                      Suspend
                    </button>
                  </article>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="grid-two">
          <form
            className="card stack"
            onSubmit={(e) => {
              e.preventDefault();
              void accessWrite.run({ type: 'create_center' });
            }}
          >
            <h2>Create center (admin only)</h2>
            <label className="field">
              Center name
              <input required minLength={2} maxLength={120} value={newCenterName} onChange={(e) => setNewCenterName(e.target.value)} placeholder="e.g. Bengaluru Center" />
            </label>
            <button type="submit" className="btn-primary" data-testid="create-center-submit" disabled={newCenterName.trim().length < 2}>
              Create center
            </button>
          </form>

          <form
            className="card stack"
            onSubmit={(e) => {
              e.preventDefault();
              void accessWrite.run({ type: 'create_batch' });
            }}
          >
            <h2>Create batch (admin only)</h2>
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
              Exclude from center averages (Sahadev / Sahadev-Working only)
            </label>
            <button type="submit" className="btn-primary" data-testid="create-batch-submit" disabled={!newBatchCenter || newBatchName.trim().length < 2}>
              Create batch
            </button>
          </form>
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
                'Action will be recorded in the append-only audit log.',
              ]
            : []
        }
        confirmLabel="Suspend account"
        testId="confirm-access-suspend"
        busy={accessWrite.state === 'saving'}
        onCancel={() => setSuspendTarget(null)}
        onConfirm={() => void accessWrite.run({ type: 'suspend' })}
      />
    </section>
  );
}

export function ScoringRulesScreen({ workspace }: { workspace: AdminWorkspaceData }) {
  const { readStatus, readError, lockedReason, retry, dataset, previewMode, mutateDataset } = workspace;
  const online = useOnlineStatus();

  const [rescoreBatch, setRescoreBatch] = useState('');
  const [rescoreFrom, setRescoreFrom] = useState<DateString>('2026-01-01');
  const [rescoreTo, setRescoreTo] = useState<DateString>(workspace.today);
  const [previewSummary, setPreviewSummary] = useState<{ batchName: string; affectedCards: number } | null>(null);
  const [confirmRescore, setConfirmRescore] = useState(false);

  const rescoreWrite = useAdminWriteAction<{ batchId: string; from: DateString; to: DateString }>(
    previewMode,
    online,
    (input) => {
      const batchName = dataset.batches.find((b) => b.id === input.batchId)?.name ?? input.batchId;
      mutateDataset((curr) => ({
        ...curr,
        auditLog: [
          {
            id: `audit-${Date.now()}`,
            createdAt: new Date().toISOString(),
            actorLabel: 'admin@sadhana',
            action: 'rescore_preview_blocked',
            targetLabel: batchName,
            detailSummary: `range=${input.from}..${input.to} (BLOCKED: official chart missing)`,
          },
          ...curr.auditLog,
        ],
      }));
      setConfirmRescore(false);
    },
  );

  const runPreview = () => {
    const batch = dataset.batches.find((b) => b.id === rescoreBatch);
    if (!batch) return;
    const affectedCards = dataset.devotees
      .filter((d) => d.batchId === batch.id)
      .reduce((sum, d) => sum + (dataset.cardsByUser[d.userId]?.filter((c) => c.cardDate >= rescoreFrom && c.cardDate <= rescoreTo).length ?? 0), 0);
    setPreviewSummary({ batchName: batch.name, affectedCards });
  };

  return (
    <section className="stack" aria-labelledby="scoring-heading" data-testid="screen-scoring">
      <div className="page-header">
        <div>
          <h1 id="scoring-heading">Scoring rules</h1>
          <p className="muted">Effective-dated per-batch scoring rules. No score bands, targets, or max marks may be invented.</p>
        </div>
        <span className="badge badge-warn">BLOCKED / TEST_ONLY</span>
      </div>

      <BlockedBanner area="scoring" testId="scoring-rules-blocked" />
      <WriteStateBanner state={rescoreWrite.state} error={rescoreWrite.error} testIdPrefix="rescore-write" />

      <StatePanel
        status={readStatus}
        error={readError}
        lockedReason={lockedReason}
        retry={retry}
        emptyTitle="No scoring rules loaded"
        emptyMessage="Official score rules are blocked until docs/inputs/ contains the authoritative batch charts."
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
                    <th>Max marks</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {dataset.scoringRules.map((rule) => (
                    <tr key={rule.id}>
                      <td><strong>{rule.batchName}</strong></td>
                      <td className="mono">{rule.effectiveFrom}</td>
                      <td className="mono">{rule.requiredFields.join(', ') || '—'}</td>
                      <td className="mono">—</td>
                      <td>
                        <span className="badge badge-warn">{rule.isTestOnly ? 'TEST_ONLY / BLOCKED' : 'BLOCKED'}</span>
                        <p className="muted">{rule.blockedReason}</p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card stack" data-testid="rescore-panel">
          <h2>Re-score preview &amp; apply (admin only)</h2>
          <p className="muted">Back-dated rules never change past cards automatically until an admin previews and confirms a re-score.</p>
          <div className="filter-bar">
            <label className="field">
              Batch
              <select data-testid="rescore-batch" value={rescoreBatch} onChange={(e) => { setRescoreBatch(e.target.value); setPreviewSummary(null); }}>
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
            <button type="button" data-testid="rescore-preview-btn" disabled={!rescoreBatch} onClick={runPreview}>
              Preview re-score
            </button>
          </div>

          {previewSummary && (
            <div className="card-subtle row-wrap" style={{ justifyContent: 'space-between' }} data-testid="rescore-preview-result">
              <div>
                <strong>Preview for {previewSummary.batchName}</strong>
                <p className="muted">
                  Date range {rescoreFrom} to {rescoreTo} · {previewSummary.affectedCards} stored cards in range · Score computation remains BLOCKED / TEST_ONLY until official chart exists.
                </p>
              </div>
              <button type="button" className="btn-danger" data-testid="rescore-apply-btn" onClick={() => setConfirmRescore(true)}>
                Apply re-score
              </button>
            </div>
          )}
        </div>
      </StatePanel>

      <ConfirmDialog
        open={confirmRescore}
        title="Confirm batch re-score"
        summary={previewSummary ? `Apply re-score for ${previewSummary.batchName} from ${rescoreFrom} to ${rescoreTo}?` : ''}
        changes={
          previewSummary
            ? [
                `Batch "${previewSummary.batchName}" cards between ${rescoreFrom} and ${rescoreTo} (${previewSummary.affectedCards} cards) will be re-evaluated.`,
                'Because official chart inputs are missing, cards remain marked BLOCKED / TEST_ONLY.',
                'This operation is written to the append-only audit log.',
              ]
            : []
        }
        confirmLabel="Confirm re-score"
        testId="confirm-rescore-dialog"
        busy={rescoreWrite.state === 'saving'}
        onCancel={() => setConfirmRescore(false)}
        onConfirm={() => void rescoreWrite.run({ batchId: rescoreBatch, from: rescoreFrom, to: rescoreTo })}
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
      if (q && !row.actorLabel.toLowerCase().includes(q) && !row.targetLabel.toLowerCase().includes(q) && !row.action.toLowerCase().includes(q)) {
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
          <p className="muted">Append-only staff action ledger. Updates and deletes are blocked at database level.</p>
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
        emptyMessage="Audit log entries require connected staff data hooks."
      >
        {filtered.length === 0 ? (
          <div className="card-subtle"><p>No audit log entries match your filter.</p></div>
        ) : (
          <div className="card stack">
            <div className="table-wrap desktop-only-table">
              <table className="data-table" data-testid="audit-table">
                <thead>
                  <tr>
                    <th>Time (IST)</th>
                    <th>Actor</th>
                    <th>Action</th>
                    <th>Target</th>
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((row) => (
                    <tr key={row.id}>
                      <td className="mono">{formatIstDateTime(row.createdAt)}</td>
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
                    <span className="mono muted">{formatIstDateTime(row.createdAt)}</span>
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
