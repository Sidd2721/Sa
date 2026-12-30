import { useEffect, useMemo, useState } from 'react';
import { Bell, CheckCircle2, ExternalLink, Plus, Send, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { StatePanel, WriteStateBanner } from '../ui/StatePanel';
import {
  currentIstDateTimeLocal,
  deleteAnnouncementRpc,
  findDisallowedBodyLinks,
  formatIstDateTime,
  istDateTimeLocalToIso,
  publishAnnouncementRpc,
  useAdminWriteAction,
  useOnlineStatus,
  validateHttpsLink,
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
  const [deleteTarget, setDeleteTarget] = useState<AdminAnnouncementRow | null>(null);

  const feedWrite = useAdminWriteAction<{ postId: string }>(
    previewMode,
    online,
    ({ postId }) => {
      mutateDataset((curr) => ({
        ...curr,
        announcements: curr.announcements.map((a) =>
          a.id === postId
            ? { ...a, title: '[deleted]', body: '', linkUrl: null, deletedAt: new Date().toISOString() }
            : a,
        ),
        auditLog: [
          {
            id: `audit-${Date.now()}`,
            createdAt: new Date().toISOString(),
            actorLabel: 'staff@sadhana',
            action: 'delete_announcement',
            targetLabel: deleteTarget?.title ?? postId,
            detailSummary: `post_id=${postId} (content cleared)`,
          },
          ...curr.auditLog,
        ],
      }));
      setDeleteTarget(null);
    },
    async ({ postId }) => {
      await deleteAnnouncementRpc(postId);
      mutateDataset((curr) => ({
        ...curr,
        announcements: curr.announcements.map((a) =>
          a.id === postId
            ? { ...a, title: '[deleted]', body: '', linkUrl: null, deletedAt: new Date().toISOString() }
            : a,
        ),
      }));
      setDeleteTarget(null);
      return true;
    },
  );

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
            <option value="deleted">Deleted</option>
          </select>
        </label>
      </div>

      <StatePanel
        status={readStatus}
        error={readError}
        lockedReason={lockedReason}
        retry={retry}
        emptyTitle="No announcements yet"
        emptyMessage="Create an announcement in Compose to reach devotees in your scope."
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
                  <p className="muted">Content was cleared on deletion.</p>
                ) : (
                  <>
                    <p style={{ whiteSpace: 'pre-wrap' }}>{post.body}</p>
                    {post.linkUrl && (
                      <p>
                        <a href={post.linkUrl} target="_blank" rel="noopener noreferrer" className="row-wrap" style={{ display: 'inline-flex', gap: '0.35rem' }}>
                          <ExternalLink size={16} strokeWidth={1.75} aria-hidden="true" />
                          <span>{post.linkUrl}</span>
                        </a>
                      </p>
                    )}
                  </>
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

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Confirm post deletion"
        summary={deleteTarget ? `Delete announcement "${deleteTarget.title}" (${deleteTarget.audienceLabel})?` : ''}
        changes={
          deleteTarget
            ? [
                `Title "${deleteTarget.title}" is permanently replaced with "[deleted]".`,
                'Message body and any attached link are cleared and become unreadable.',
                'Devotee devices syncing after deletion will receive the redacted notice.',
              ]
            : []
        }
        confirmLabel="Delete post"
        testId="confirm-delete-post"
        busy={feedWrite.state === 'saving'}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) void feedWrite.run({ postId: deleteTarget.id });
        }}
      />
    </section>
  );
}

export function ComposeScreen({
  workspace,
  staffRole = 'admin',
  staffCenterId = null,
}: {
  workspace: AdminWorkspaceData;
  staffRole?: 'in_charge' | 'admin';
  staffCenterId?: string | null;
}) {
  const { dataset, previewMode, mutateDataset } = workspace;
  const online = useOnlineStatus();

  const defaultAudience = staffRole === 'in_charge' && staffCenterId ? `center:${staffCenterId}` : 'all';
  const [audience, setAudience] = useState(defaultAudience);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [publishAtLocal, setPublishAtLocal] = useState(() => currentIstDateTimeLocal());
  const [previewOpen, setPreviewOpen] = useState(true);
  const [lastStats, setLastStats] = useState<{ sent: number; reached: number; failed: number; seen: number; acknowledged: number } | null>(null);
  const [pushNote, setPushNote] = useState<string | null>(null);

  useEffect(() => {
    if (staffRole === 'in_charge') {
      const targetCenter = staffCenterId ?? dataset.centers[0]?.id ?? '';
      if (targetCenter && audience !== `center:${targetCenter}`) {
        setAudience(`center:${targetCenter}`);
      }
    }
  }, [staffRole, staffCenterId, dataset.centers, audience]);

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
  const bodyLinkIssue = useMemo(() => findDisallowedBodyLinks(body), [body]);
  const linkFieldIssue = useMemo(() => {
    if (!linkUrl.trim()) return null;
    try {
      validateHttpsLink(linkUrl);
      return null;
    } catch (cause) {
      return cause instanceof Error ? cause.message : 'Invalid https:// URL.';
    }
  }, [linkUrl]);

  const publishIso = useMemo(() => istDateTimeLocalToIso(publishAtLocal), [publishAtLocal]);

  const publishHook = useAdminWriteAction<void>(
    previewMode,
    online,
    () => {
      const selectedCenter = audience.startsWith('center:') ? audience.slice('center:'.length) : null;
      const selectedBatch = audience.startsWith('batch:') ? audience.slice('batch:'.length) : null;
      const stats = { sent: 0, reached: 0, failed: 0, seen: 0, acknowledged: 0 };
      const safeLink = linkUrl.trim() ? validateHttpsLink(linkUrl) : null;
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
            linkUrl: safeLink,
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
      setLinkUrl('');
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
        linkUrl: linkUrl.trim() || null,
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
            linkUrl: linkUrl.trim() || null,
            publishAt: publishIso,
            deletedAt: null,
            stats: res.stats,
          },
          ...curr.announcements,
        ],
      }));
      setTitle('');
      setBody('');
      setLinkUrl('');
      return true;
    },
  );

  const hasValidationError = personalContentBlocked || Boolean(bodyLinkIssue) || Boolean(linkFieldIssue);

  return (
    <section className="stack" aria-labelledby="compose-heading" data-testid="announcement-composer">
      <div className="page-header">
        <div>
          <h1 id="compose-heading">Compose announcement</h1>
          <p className="muted">
            Plain text and secure https:// links only. All schedules use India Standard Time (IST / Asia/Kolkata).
          </p>
        </div>
        <span className="badge badge-neutral" data-testid="compose-audience-badge">
          <Bell size={14} strokeWidth={1.75} aria-hidden="true" />
          Audience: {audienceLabel}
        </span>
      </div>

      {dataset.runtimeConfig.pauseAnnouncements && (
        <aside className="banner banner-warn" data-testid="compose-paused-notice" role="status">
          <strong>Announcements push delivery is currently paused</strong>
          <p style={{ margin: 0 }}>New posts will still save to the feed, while push delivery remains paused in Settings &amp; support.</p>
        </aside>
      )}

      <WriteStateBanner state={publishHook.state} error={publishHook.error} testIdPrefix="compose-write" />
      {pushNote && <div className="banner banner-neutral" role="status" data-testid="compose-push-note"><p style={{ margin: 0 }}>{pushNote}</p></div>}

      <div className="grid-two">
        <form
          className="card stack"
          onSubmit={(e) => {
            e.preventDefault();
            if (!hasValidationError) void publishHook.run();
          }}
        >
          <label className="field">
            Audience
            <select data-testid="compose-audience" value={audience} onChange={(e) => setAudience(e.target.value)} disabled={staffRole === 'in_charge'}>
              {staffRole === 'admin' && <option value="all">All active devotees (Admin only)</option>}
              {(staffRole === 'admin'
                ? dataset.centers
                : dataset.centers.filter((c) => !staffCenterId || c.id === staffCenterId)
              ).map((c) => (
                <option key={c.id} value={`center:${c.id}`}>Center: {c.name}</option>
              ))}
              {staffRole === 'admin' && dataset.batches.map((b) => (
                <option key={b.id} value={`batch:${b.id}`}>Batch: {b.name}</option>
              ))}
            </select>
          </label>
          {staffRole === 'in_charge' && (
            <p className="muted" style={{ margin: 0 }}>Center in-charges can post announcements to their own center channel only.</p>
          )}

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
            Message (plain text, max 10,000 characters)
            <textarea
              data-testid="compose-body"
              value={body}
              maxLength={10000}
              required
              onChange={(e) => setBody(e.target.value)}
              placeholder="Generic center or batch guidance without personal data…"
            />
          </label>

          <label className="field">
            Optional secure link (https:// only)
            <input
              type="url"
              data-testid="compose-link-url"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              placeholder="https://example.org/schedule"
            />
          </label>

          {personalContentBlocked && (
            <div className="banner banner-danger" role="alert" data-testid="compose-privacy-guard">
              <strong>Personal or score words detected</strong>
              <p style={{ margin: 0 }}>Announcements must not mention scores, marks, percentages, names, emails, phones, or birth dates.</p>
            </div>
          )}

          {(bodyLinkIssue || linkFieldIssue) && (
            <div className="banner banner-danger" role="alert" data-testid="compose-link-guard">
              <strong>Invalid link or formatting</strong>
              <p style={{ margin: 0 }}>{bodyLinkIssue ?? linkFieldIssue}</p>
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

          <div className="row-wrap">
            <button type="button" data-testid="compose-preview-toggle" onClick={() => setPreviewOpen((v) => !v)}>
              {previewOpen ? 'Hide preview' : 'Show preview'}
            </button>
            <button
              type="submit"
              className="button button--gold"
              data-testid="compose-publish-btn"
              disabled={!title.trim() || !body.trim() || hasValidationError || publishHook.state === 'saving'}
            >
              <Send size={18} strokeWidth={1.75} aria-hidden="true" />
              {publishHook.state === 'saving' ? 'Publishing…' : 'Publish announcement'}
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
                <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{body.trim() || 'Message preview appears here as you type.'}</p>
                {linkUrl.trim() && !linkFieldIssue && (
                  <p style={{ margin: 0 }} className="mono">{linkUrl.trim()}</p>
                )}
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
