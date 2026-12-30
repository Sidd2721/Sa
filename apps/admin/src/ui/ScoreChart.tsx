export type ChartDatum = {
  label: string;
  value: number | null;
  meta?: string;
  tone?: 'gold' | 'sky' | 'leaf' | 'teal' | 'kumkum';
};

export function ScoreChart({ title, items, testId }: { title: string; items: readonly ChartDatum[]; testId: string }) {
  return (
    <div className="card" data-testid={testId}>
      <h3>{title}</h3>
      {items.length === 0 ? (
        <p className="muted">No chart items available.</p>
      ) : (
        <div className="chart-box" role="list" aria-label={title}>
          {items.map((item) => {
            const pct = item.value === null ? null : Math.max(0, Math.min(100, item.value));
            const toneClass = item.tone ? `chart-fill--${item.tone}` : '';
            return (
              <div className="chart-row" role="listitem" key={item.label}>
                <span>
                  <strong>{item.label}</strong>
                  {item.meta ? <span className="muted" style={{ display: 'block' }}>{item.meta}</span> : null}
                </span>
                <div className="chart-track" aria-hidden="true">
                  <div className={`chart-fill ${toneClass}`} style={{ width: `${pct ?? 0}%`, opacity: pct === null ? 0.15 : 1 }} />
                </div>
                <span className="mono">{pct === null ? '—' : `${pct}%`}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
