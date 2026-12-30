import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ArrowRight, Search, X } from 'lucide-react';
import type { AdminSection, AdminWorkspaceData } from './adminData';

type CommandHit = {
  id: string;
  label: string;
  category: string;
  section: AdminSection;
  devoteeId?: string;
};

const SECTION_COMMANDS: readonly { id: AdminSection; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'center-scores', label: 'Center scores' },
  { id: 'devotees', label: 'Devotees' },
  { id: 'inactive', label: 'Inactive' },
  { id: 'access', label: 'Access & invites' },
  { id: 'scoring', label: 'Scoring rules' },
  { id: 'audit', label: 'Audit log' },
  { id: 'updates', label: 'Updates' },
  { id: 'compose', label: 'Compose announcement' },
  { id: 'settings', label: 'Settings & support' },
];

export function CommandSearchModal({
  open,
  workspace,
  onClose,
  onNavigate,
}: {
  open: boolean;
  workspace: AdminWorkspaceData;
  onClose: () => void;
  onNavigate: (section: AdminSection, devoteeId?: string) => void;
}) {
  const titleId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) return undefined;
    setQuery('');
    const timer = window.setTimeout(() => inputRef.current?.focus(), 0);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const hits = useMemo<CommandHit[]>(() => {
    const q = query.trim().toLowerCase();
    const sectionHits: CommandHit[] = SECTION_COMMANDS
      .filter((item) => !q || item.label.toLowerCase().includes(q))
      .map((item) => ({
        id: `sec-${item.id}`,
        label: item.label,
        category: 'Section',
        section: item.id,
      }));

    const devoteeHits: CommandHit[] = workspace.dataset.devotees
      .filter(
        (d) =>
          !q
          || d.displayName.toLowerCase().includes(q)
          || d.email.toLowerCase().includes(q)
          || d.centerName.toLowerCase().includes(q)
          || (d.supportCode ? d.supportCode.toLowerCase().includes(q) : false),
      )
      .slice(0, 8)
      .map((d) => ({
        id: `dev-${d.userId}`,
        label: `${d.displayName} (${d.email})`,
        category: `${d.centerName || 'Devotee'}${d.supportCode ? ` · Code ${d.supportCode}` : ''}`,
        section: 'devotee-profile',
        devoteeId: d.userId,
      }));

    const postHits: CommandHit[] = workspace.dataset.announcements
      .filter((a) => !a.deletedAt && (!q || a.title.toLowerCase().includes(q)))
      .slice(0, 4)
      .map((a) => ({
        id: `post-${a.id}`,
        label: a.title,
        category: 'Announcement',
        section: 'updates',
      }));

    return [...devoteeHits, ...sectionHits, ...postHits].slice(0, 12);
  }, [query, workspace.dataset.devotees, workspace.dataset.announcements]);

  if (!open) return null;

  const choose = (hit: CommandHit) => {
    onNavigate(hit.section, hit.devoteeId);
    onClose();
  };

  return (
    <div
      className="dialog-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="dialog-panel stack"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-testid="command-search-dialog"
      >
        <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
          <div className="row-wrap">
            <Search size={20} strokeWidth={1.75} aria-hidden="true" />
            <h2 id={titleId} style={{ margin: 0 }}>Quick search</h2>
          </div>
          <button type="button" className="btn-ghost" data-testid="command-search-close" aria-label="Close search" onClick={onClose}>
            <X size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <label className="field">
          Search devotees, support codes, sections, or updates
          <input
            ref={inputRef}
            type="search"
            data-testid="command-search-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && hits[0]) {
                e.preventDefault();
                choose(hits[0]);
              }
            }}
            placeholder="Name, email, support code, or section…"
          />
        </label>

        {hits.length === 0 ? (
          <p className="muted" data-testid="command-search-empty">No matching records in your staff scope.</p>
        ) : (
          <ul className="command-results" data-testid="command-search-results">
            {hits.map((hit) => (
              <li key={hit.id}>
                <button
                  type="button"
                  className="command-result-btn"
                  data-testid={`command-hit-${hit.id}`}
                  onClick={() => choose(hit)}
                >
                  <span>
                    <strong>{hit.label}</strong>
                    <span className="muted" style={{ display: 'block' }}>{hit.category}</span>
                  </span>
                  <ArrowRight size={18} strokeWidth={1.75} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
