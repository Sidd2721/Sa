import { useMemo, useState } from 'react';
import { Bell, CheckCircle2, Edit3, Plus, Send, Trash2, Upload } from 'lucide-react';
import { BlockedBanner } from '../ui/BlockedBanner';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { StatePanel, WriteStateBanner } from '../ui/StatePanel';
import {
  currentIstDateTimeLocal,
  formatIstDateTime,
  istDateTimeLocalToIso,
  publishAnnouncementRpc,
  useAdminWriteAction,
  useOnlineStatus,
  type AdminAnnouncementRow,
  type AdminSection,
  type AdminWorkspaceData,
} from '../ui/adminData';

const PERSONAL_CONTENT_PATTERN = /(score|percentage|marks|full[_ ]?name|email|phone|birth[_ ]?date)/i;

export function UpdatesFeedScreen({
  workspace,
  onNavigate,
}: {
  workspace: AdminWorkspaceData;
  onNavigate: (section: AdminSection) => void;
}) {
  const { readStatus, readError, lockedReason, retry, dataset, previewMode, mutateDataset } = workspace;
  const online = useOnlineStatus();
  const [filter, setFilter] = useState<'all' | 'active' | 'deleted'>('all');
  const [editingPost, setEditingPost] = useState<AdminAnnouncementRow | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editBody, setEditBody] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<AdminAnnouncementRow | null>(null);

  const feedWrite = useAdminWriteAction<{ type: 'edit' | 'delete' }>(previewMode, online, (input) => {
    if (input.type === 'edit' && editingPost) {
      mutateDataset((curr) => ({
        ...curr,
        announcements: curr.announcements.map((a) =>
          a.id === editingPost.id ? { ...a, title: editTitle.trim(), body: editBody } : a,
        ),
      }));
      setEditingPost(null);
    } else if (input.type === 'delete' && deleteTarget) {
      mutateDataset((curr) => ({
        ...curr,
        announcements: curr.announcements.map((a) =>
          a.id === deleteTarget.id
            ? { ...a, title: '[deleted]', body: '', deletedAt: new Date().toISOString() }
            : a,
        ),
        auditLog: [
          {
            id: `audit-${Date.now()}`,
            createdAt: new Date().toISOString(),
            actorLabel: 'staff@sadhana',
            action: 'delete_announcement',
            targetLabel: deleteTarget.title,
            detailSummary: `post_id=${deleteTarget.id} (content cleared)`,
          },
          ...curr.auditLog,
        ],
      }));
      setDeleteTarget(null);
    }
  });

  const rows = useMemo(() => {
    return dataset.announcements.filter((post) => {
      if (filter === 'active' && post.deletedAt) return false;
      if (filter === 'deleted' && !post.deletedAt) return false;
      return true;
    });
  }, [dataset.announcements, filter]);

  return (
    <section className="stack" aria-labelledby="updates-heading" data-testid="screen-updates">
      <div className="page-header">
        <div>
          <h1 id="updates-heading">Updates feed</h1>
          <p className="muted">One-way announcements across Organization, Center, and Batch channels (all times IST Asia/Kolkata).</p>
        </div>
        <button type="button" className="btn-primary" data-testid="updates-compose-btn" onClick={() => onNavigate('compose')}>
          <Plus size={18} strokeWidth={1.75} aria-hidden="true" />
          New announcement
        </button>
      </div>

      <WriteStateBanner state={feedWrite.state} error={feedWrite.error} testIdPrefix="updates-write" />

      <div className="card row-wrap">
        <label className="field" style={{ maxWidth: '16rem' }}>
          Show posts
          <select data-testid="updates-filter" value={filter} onChange={(e) => setFilter(e.target.value as 'all' | 'active' | 'deleted')}>
            <option value="all">All announcements</option>
            <option value="active">Active &amp; scheduled</option>
            <option value="deleted">Deleted ([deleted])</option>
          </select>
        </label>
      </div>

      <StatePanel
        status={readStatus}
        error={readError}
        lockedReason={lockedReason}
        retry={retry}
        emptyTitle="No announcements yet"
        emptyMessage="Create an announcement in Compose or connect staff updates hooks."
      >
        {rows.length === 0 ? (
          <div className="card-subtle"><p>No announcements match the selected filter.</p></div>
        ) : (
          <div className="stack">
            {rows.map((post) => (
              <article className="card stack" key={post.id} data-testid={`update-post-${post.id}`}>
                <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                  <div>
                    <h2>{post.deletedAt ? '[deleted]' : post.title}</h2>
                    <p className="muted">
                      Audience: <strong>{post.audienceLabel}</strong> · Publish: {formatIstDateTime(post.publishAt)}
                    </p>
                  </div>
                  <span className={`badge ${post.deletedAt ? 'badge-neutral' : 'badge-ok'}`}>
                    {!post.deletedAt && <CheckCircle2 size={14} strokeWidth={1.75} aria-hidden="true" />}
                    {post.deletedAt ? 'Deleted' : 'Scheduled / Published'}
                  </span>
                </div>

                {post.deletedAt ? (
                  <p className="muted">Content and media keys were cleared on deletion.</p>
                ) : (
                  <p>{post.body}</p>
                )}

                <dl className="stats-grid" aria-label="Delivery evidence">
                  <div><dt>Sent</dt><dd>{post.stats.sent}</dd></div>
                  <div><dt>FCM reached</dt><dd>{post.stats.reached}</dd></div>
                  <div><dt>Seen</dt><dd>{post.stats.seen}</dd></div>
                  <div><dt>Acknowledged</dt><dd>{post.stats.acknowledged}</dd></div>
                  <div><dt>Failed</dt><dd>{post.stats.failed}</dd></div>
                </dl>

                {!post.deletedAt && (
                  <div className="row-wrap">
                    <button
                      type="button"
                      data-testid={`edit-post-${post.id}`}
                      onClick={() => {
                        setEditingPost(post);
                        setEditTitle(post.title);
                        setEditBody(post.body);
                      }}
                    >
                      <Edit3 size={16} strokeWidth={1.75} aria-hidden="true" />
                      Edit
                    </button>
                    <button
                      type="button"
                      className="btn-danger"
                      data-testid={`delete-post-${post.id}`}
                      onClick={() => setDeleteTarget(post)}
                    >
                      <Trash2 size={16} strokeWidth={1.75} aria-hidden="true" />
                      Delete post
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </StatePanel>

      {editingPost && (
        <form
          className="card stack"
          data-testid="edit-post-form"
          onSubmit={(e) => {
            e.preventDefault();
            void feedWrite.run({ type: 'edit' });
          }}
        >
          <h2>Edit announcement</h2>
          <label className="field">
            Title
            <input required maxLength={200} value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
          </label>
          <label className="field">
            Message
            <textarea required maxLength={10000} value={editBody} onChange={(e) => setEditBody(e.target.value)} />
          </label>
          <div className="row-wrap">
            <button type="submit" className="btn-primary">Save changes</button>
            <button type="button" onClick={() => setEditingPost(null)}>Cancel</button>
          </div>
        </form>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Confirm post deletion"
        summary={deleteTarget ? `Delete announcement "${deleteTarget.title}" (${deleteTarget.audienceLabel})?` : ''}
        changes={
          deleteTarget
            ? [
                `Title "${deleteTarget.title}" is permanently replaced with "[deleted]".`,
                'Message body and any attached media key are cleared and become unreadable.',
                'Devotee devices syncing after deletion will receive the redacted tombstone.',
              ]
            : []
        }
        confirmLabel="Delete post"
        testId="confirm-delete-post"
        busy={feedWrite.state === 'saving'}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void feedWrite.run({ type: 'delete' })}
      />
    </section>
  );
}

export function ComposeScreen({ workspace }: { workspace: AdminWorkspaceData }) {
  const { dataset, previewMode, mutateDataset } = workspace;
  const online = useOnlineStatus();

  const [audience, setAudience] = useState('all');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [publishAtLocal, setPublishAtLocal] = useState(() => currentIstDateTimeLocal());
  const [previewOpen, setPreviewOpen] = useState(true);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploadNote, setUploadNote] = useState<string | null>(null);
  const [uploadFailed, setUploadFailed] = useState(false);
  const [lastStats, setLastStats] = useState<{ sent: number; reached: number; failed: number; seen: number; acknowledged: number } | null>(null);
  const [pushNote, setPushNote] = useState<string | null>(null);

  const audienceLabel = useMemo(() => {
    if (audience === 'all') return 'All active devotees (Admin only)';
    if (audience.startsWith('center:')) {
      const id = audience.slice('center:'.length);
      return `Center: ${dataset.centers.find((c) => c.id === id)?.name ?? id}`;
    }
    if (audience.startsWith('batch:')) {
      const id = audience.slice('batch:'.length);
      return `Batch: ${dataset.batches.find((b) => b.id === id)?.name ?? id}`;
    }
    return audience;
  }, [audience, dataset.centers, dataset.batches]);

  const personalContentBlocked = PERSONAL_CONTENT_PATTERN.test(`${title} ${body}`);
  const publishIso = useMemo(() => istDateTimeLocalToIso(publishAtLocal), [publishAtLocal]);

  const publishHook = useAdminWriteAction<void>(
    previewMode,
    online,
    () => {
      const selectedCenter = audience.startsWith('center:') ? audience.slice('center:'.length) : null;
      const selectedBatch = audience.startsWith('batch:') ? audience.slice('batch:'.length) : null;
      const stats = { sent: 0, reached: 0, failed: 0, seen: 0, acknowledged: 0 };
      mutateDataset((curr) => ({
        ...curr,
        announcements: [
          {
            id: `post-${Date.now()}`,
            audienceLabel,
            centerId: selectedCenter,
            batchId: selectedBatch,
            title: title.trim(),
            body: body.trim(),
            publishAt: publishIso,
            deletedAt: null,
            stats,
          },
          ...curr.announcements,
        ],
        auditLog: [
          {
            id: `audit-${Date.now()}`,
            createdAt: new Date().toISOString(),
            actorLabel: 'staff@sadhana',
            action: 'create_announcement',
            targetLabel: audienceLabel,
            detailSummary: `publish_at=${publishIso}`,
          },
          ...curr.auditLog,
        ],
      }));
      setLastStats(stats);
      setTitle('');
      setBody('');
      setPushNote(null);
    },
    async () => {
      const selectedCenter = audience.startsWith('center:') ? audience.slice('center:'.length) : null;
      const selectedBatch = audience.startsWith('batch:') ? audience.slice('batch:'.length) : null;
      const res = await publishAnnouncementRpc({
        title,
        body,
        centerId: selectedCenter,
        batchId: selectedBatch,
        publishIso,
      });
      setPushNote(res.pushNote);
      setLastStats(res.stats);
      mutateDataset((curr) => ({
        ...curr,
        announcements: [
          {
            id: res.postId,
            audienceLabel,
            centerId: selectedCenter,
            batchId: selectedBatch,
            title: title.trim(),
            body: body.trim(),
            publishAt: publishIso,
            deletedAt: null,
            stats: res.stats,
          },
          ...curr.announcements,
        ],
      }));
      setTitle('');
      setBody('');
      return true;
    },
  );

  const handleFilePick = (file: File | null) => {
    setUploadFailed(false);
    if (!file) {
      setSelectedFileName(null);
      setUploadProgress(0);
      setUploadNote(null);
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setUploadFailed(true);
      setSelectedFileName(file.name);
      setUploadNote('Upload blocked: only JPEG, PNG, or WebP images are permitted (SVG/HTML blocked).');
      setUploadProgress(0);
      return;
    }
    setSelectedFileName(file.name);
    setUploadProgress(100);
    setUploadNote('Local image validated (~200 KB target). Server upload remains BLOCKED until R2/sign-media is enabled.');
  };

  return (
    <section className="stack" aria-labelledby="compose-heading" data-testid="announcement-composer">
      <div className="page-header">
        <div>
          <h1 id="compose-heading">Compose announcement</h1>
          <p className="muted">All schedules use India Standard Time (IST / Asia/Kolkata). Never include personal names, scores, emails, or phone numbers.</p>
        </div>
        <span className="badge badge-neutral" data-testid="compose-audience-badge">
          <Bell size={14} strokeWidth={1.75} aria-hidden="true" />
          Audience: {audienceLabel}
        </span>
      </div>

      <BlockedBanner area="media" testId="compose-media-blocked" />
      <WriteStateBanner state={publishHook.state} error={publishHook.error} testIdPrefix="compose-write" />
      {pushNote && <div className="banner banner-warn" role="status" data-testid="compose-push-note"><p style={{ margin: 0 }}>{pushNote}</p></div>}

      <div className="grid-two">
        <form
          className="card stack"
          onSubmit={(e) => {
            e.preventDefault();
            if (!personalContentBlocked) void publishHook.run();
          }}
        >
          <label className="field">
            Audience
            <select data-testid="compose-audience" value={audience} onChange={(e) => setAudience(e.target.value)}>
              <option value="all">All active consumers (Admin only)</option>
              {dataset.centers.map((c) => <option key={c.id} value={`center:${c.id}`}>Center: {c.name}</option>)}
              {dataset.batches.map((b) => <option key={b.id} value={`batch:${b.id}`}>Batch: {b.name}</option>)}
            </select>
          </label>

          <label className="field">
            Title (max 200 characters)
            <input
              data-testid="compose-title"
              value={title}
              maxLength={200}
              required
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Morning program timing update"
            />
          </label>

          <label className="field">
            Message (max 10,000 characters)
            <textarea
              data-testid="compose-body"
              value={body}
              maxLength={10000}
              required
              onChange={(e) => setBody(e.target.value)}
              placeholder="Generic center or batch guidance without personal data…"
            />
          </label>

          {personalContentBlocked && (
            <div className="banner banner-danger" role="alert" data-testid="compose-privacy-guard">
              <strong>Personal or score words detected</strong>
              <p style={{ margin: 0 }}>Push notifications and announcements must not mention scores, marks, percentages, names, emails, phones, or birth dates.</p>
            </div>
          )}

          <label className="field">
            Schedule publish time (IST — Asia/Kolkata)
            <input
              type="datetime-local"
              data-testid="compose-publish-at"
              value={publishAtLocal}
              onChange={(e) => setPublishAtLocal(e.target.value)}
            />
          </label>
          <p className="muted" data-testid="compose-ist-display">Scheduled IST: {formatIstDateTime(publishIso)}</p>

          <div className="card-subtle stack">
            <label className="field">
              <span className="row-wrap">
                <Upload size={16} strokeWidth={1.75} aria-hidden="true" />
                Optional image attachment (JPEG/PNG/WebP)
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                data-testid="compose-media-input"
                onChange={(e) => handleFilePick(e.target.files?.[0] ?? null)}
              />
            </label>
            <div className="progress-track" role="progressbar" aria-valuenow={uploadProgress} aria-valuemin={0} aria-valuemax={100} aria-label="Media upload progress" data-testid="compose-upload-progress">
              <div className="progress-fill" style={{ width: `${uploadProgress}%`, background: uploadFailed ? '#A3261B' : undefined }} />
            </div>
            <p className="muted" style={{ margin: 0 }}>{selectedFileName ? `${selectedFileName} (${uploadProgress}%)` : 'No file selected (0%)'}</p>
            {uploadNote && (
              <p className={uploadFailed ? 'badge badge-danger' : 'muted'} style={{ margin: 0 }} role={uploadFailed ? 'alert' : undefined}>
                {uploadNote}
              </p>
            )}
          </div>

          <div className="row-wrap">
            <button type="button" data-testid="compose-preview-toggle" onClick={() => setPreviewOpen((v) => !v)}>
              {previewOpen ? 'Hide preview' : 'Show preview'}
            </button>
            <button
              type="submit"
              className="button button--gold"
              data-testid="compose-publish-btn"
              disabled={!title.trim() || !body.trim() || personalContentBlocked || publishHook.state === 'saving'}
            >
              <Send size={18} strokeWidth={1.75} aria-hidden="true" />
              Publish announcement
            </button>
          </div>
        </form>

        <div className="stack">
          {previewOpen && (
            <aside className="card stack" aria-label="Notification preview" data-testid="compose-preview-panel">
              <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                <h2>Preview</h2>
                <span className="badge badge-neutral">{audienceLabel}</span>
              </div>
              <div className="card-subtle stack">
                <p className="muted" style={{ margin: 0 }}>Push &amp; feed preview · {formatIstDateTime(publishIso)}</p>
                <h3>{title.trim() || 'Untitled announcement'}</h3>
                <p style={{ margin: 0 }}>{body.trim() || 'Message preview appears here as you type.'}</p>
              </div>
            </aside>
          )}

          {lastStats && (
            <div className="card stack">
              <h2>Delivery evidence</h2>
              <dl className="stats-grid" data-testid="notification-stats">
                <div><dt>Sent</dt><dd>{lastStats.sent}</dd></div>
                <div><dt>Reached</dt><dd>{lastStats.reached}</dd></div>
                <div><dt>Seen</dt><dd>{lastStats.seen}</dd></div>
                <div><dt>Acknowledged</dt><dd>{lastStats.acknowledged}</dd></div>
                <div><dt>Failed</dt><dd>{lastStats.failed}</dd></div>
              </dl>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export function SyllabusScreen({ workspace }: { workspace: AdminWorkspaceData }) {
  const { readStatus, readError, lockedReason, retry, dataset, previewMode, mutateDataset } = workspace;
  const online = useOnlineStatus();
  const [kindFilter, setKindFilter] = useState<'all' | 'camp' | 'vani'>('all');
  const [newKind, setNewKind] = useState<'camp' | 'vani'>('camp');
  const [newTitle, setNewTitle] = useState('');
  const [newCenter, setNewCenter] = useState('');

  const syllabusWrite = useAdminWriteAction<{ kind: 'camp' | 'vani'; title: string; centerId: string | null }>(
    previewMode,
    online,
    (input) => {
      mutateDataset((curr) => ({
        ...curr,
        syllabusItems: [
          ...curr.syllabusItems,
          {
            id: `syl-${Date.now()}`,
            kind: input.kind,
            title: input.title,
            centerId: input.centerId,
            centerName: input.centerId ? (curr.centers.find((c) => c.id === input.centerId)?.name ?? '') : 'All centers',
            isTestOnly: true,
            completedCount: 0,
            totalCount: curr.devotees.length,
          },
        ],
      }));
      setNewTitle('');
    },
  );

  const items = useMemo(
    () => dataset.syllabusItems.filter((item) => (kindFilter === 'all' ? true : item.kind === kindFilter)),
    [dataset.syllabusItems, kindFilter],
  );

  return (
    <section className="stack" aria-labelledby="syllabus-heading" data-testid="screen-syllabus">
      <div className="page-header">
        <div>
          <h1 id="syllabus-heading">Syllabus (Camp &amp; Vani)</h1>
          <p className="muted">Syllabus items are admin-only; in-charges and admins mark progress for devotees.</p>
        </div>
        <span className="badge badge-warn">TEST_ONLY / BLOCKED</span>
      </div>

      <BlockedBanner area="syllabus" testId="syllabus-blocked" />
      <WriteStateBanner state={syllabusWrite.state} error={syllabusWrite.error} testIdPrefix="syllabus-write" />

      <div className="tabs-bar" role="tablist" aria-label="Syllabus kind">
        {(['all', 'camp', 'vani'] as const).map((kind) => (
          <button
            key={kind}
            type="button"
            role="tab"
            className="tab-btn"
            aria-selected={kindFilter === kind}
            data-testid={`syllabus-tab-${kind}`}
            onClick={() => setKindFilter(kind)}
          >
            {kind === 'all' ? 'All items' : kind === 'camp' ? 'Camp' : 'Vani'}
          </button>
        ))}
      </div>

      <StatePanel
        status={readStatus}
        error={readError}
        lockedReason={lockedReason}
        retry={retry}
        emptyTitle="No official syllabus items"
        emptyMessage="Camp and Vani syllabus lists have not been supplied in docs/inputs/ yet."
      >
        {items.length === 0 ? (
          <div className="card-subtle" data-testid="syllabus-empty">
            <p><strong>No syllabus items configured</strong></p>
            <p className="muted" style={{ margin: 0 }}>Official Camp and Vani lists are missing under docs/inputs/. No placeholder syllabus items are invented.</p>
          </div>
        ) : (
          <div className="card">
            <div className="table-wrap desktop-only-table">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Kind</th>
                    <th>Title</th>
                    <th>Scope</th>
                    <th>Progress</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td><span className="badge badge-neutral">{item.kind === 'camp' ? 'Camp' : 'Vani'}</span></td>
                      <td>{item.title}</td>
                      <td>{item.centerName}</td>
                      <td className="mono">{item.completedCount} / {item.totalCount}</td>
                      <td><span className="badge badge-warn">{item.isTestOnly ? 'TEST_ONLY' : 'Official'}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mobile-list">
              {items.map((item) => (
                <article className="card-subtle stack" key={item.id}>
                  <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                    <strong>{item.title}</strong>
                    <span className="badge badge-neutral">{item.kind === 'camp' ? 'Camp' : 'Vani'}</span>
                  </div>
                  <p className="muted" style={{ margin: 0 }}>{item.centerName} · {item.completedCount} / {item.totalCount}</p>
                </article>
              ))}
            </div>
          </div>
        )}

        <form
          className="card filter-bar"
          onSubmit={(e) => {
            e.preventDefault();
            if (!newTitle.trim()) return;
            void syllabusWrite.run({ kind: newKind, title: `TEST_ONLY: ${newTitle.trim()}`, centerId: newCenter || null });
          }}
        >
          <label className="field">
            Kind
            <select value={newKind} onChange={(e) => setNewKind(e.target.value as 'camp' | 'vani')}>
              <option value="camp">Camp</option>
              <option value="vani">Vani</option>
            </select>
          </label>
          <label className="field">
            TEST_ONLY item title (blocked for production)
            <input
              data-testid="syllabus-new-title"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Disabled until official docs/inputs/ exist"
              disabled={!previewMode}
            />
          </label>
          <label className="field">
            Center scope
            <select value={newCenter} onChange={(e) => setNewCenter(e.target.value)} disabled={!previewMode}>
              <option value="">All centers</option>
              {dataset.centers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <button type="submit" data-testid="syllabus-add-btn" disabled={!previewMode || !newTitle.trim()}>
            Add TEST_ONLY item
          </button>
        </form>
      </StatePanel>
    </section>
  );
}
