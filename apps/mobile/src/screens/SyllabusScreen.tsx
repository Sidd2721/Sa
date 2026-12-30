import { BookOpenCheck } from 'lucide-react';
import { useState } from 'react';
import { useSession } from '../data/hooks';
import { AppShell } from '../ui/AppShell';
import { StatePanel } from '../ui/StatePanel';

export function SyllabusScreen() {
  const session = useSession();
  const [tab, setTab] = useState<'camp' | 'vani'>('camp');
  const isOffline = session.status === 'offline' || !navigator.onLine;

  return (
    <AppShell
      title="Syllabus"
      subtitle="Camp and Vani study tracker"
      showBack
      backTo="/"
      showNav
      activeTab="updates"
      isOffline={isOffline}
      mainTestId="screen-syllabus"
    >
      {session.status === 'loading' && (
        <StatePanel kind="loading" title="Loading syllabus" message="Checking Camp and Vani syllabus items…" />
      )}

      {isOffline && (
        <StatePanel
          kind="offline"
          title="Offline"
          message="Syllabus progress updates require an internet connection."
        />
      )}

      <div className="banner banner--warning" data-testid="syllabus-blocked-banner" role="status">
        <div className="row-between">
          <strong>Syllabus inputs: BLOCKED</strong>
          <span className="badge badge--blocked">No official list</span>
        </div>
        <p className="caption">
          Official Camp and Vani syllabus lists have not been supplied under <code>docs/inputs/</code>. Only your center in-charge or admin can mark syllabus progress.
        </p>
      </div>

      <section className="card">
        <div className="row-wrap" role="tablist" aria-label="Syllabus kind">
          <button
            type="button"
            role="tab"
            className="chip"
            aria-selected={tab === 'camp'}
            aria-pressed={tab === 'camp'}
            data-testid="syllabus-tab-camp"
            onClick={() => setTab('camp')}
          >
            <BookOpenCheck size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>Camp</span>
          </button>
          <button
            type="button"
            role="tab"
            className="chip"
            aria-selected={tab === 'vani'}
            aria-pressed={tab === 'vani'}
            data-testid="syllabus-tab-vani"
            onClick={() => setTab('vani')}
          >
            <BookOpenCheck size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>Vani</span>
          </button>
        </div>

        <StatePanel
          kind="empty"
          title={tab === 'camp' ? 'No Camp items available' : 'No Vani items available'}
          message="Official syllabus items and a devotee syllabus read hook (useSyllabus) are pending."
        />
      </section>
    </AppShell>
  );
}
