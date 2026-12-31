export type ChartDatum = {
  label: string;
  value: number | null;
  meta?: string;
  tone?: 'gold' | 'sky' | 'leaf' | 'teal' | 'kumkum';
};

export function scoreTierInfo(value: number | null): { label: string; badgeClass: string } {
  if (value === null || !Number.isFinite(value)) {
    return { label: 'Unscored', badgeClass: 'badge-neutral' };
  }
  if (value >= 85) return { label: 'Excellent', badgeClass: 'badge-ok' };
  if (value >= 65) return { label: 'Good', badgeClass: 'badge-ok' };
  if (value >= 40) return { label: 'Needs attention', badgeClass: 'badge-warn' };
  return { label: 'Low', badgeClass: 'badge-danger' };
}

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
                <span className="mono">{pct === null ? '—' : `${Math.round(pct * 10) / 10}%`}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function CategoryRadarChart({
  title,
  dimensions,
  testId,
}: {
  title: string;
  dimensions: Readonly<Record<'soul' | 'body' | 'seva' | 'reading' | 'hearing', number | null>>;
  testId: string;
}) {
  const keys = ['soul', 'body', 'seva', 'reading', 'hearing'] as const;
  const labels: Record<(typeof keys)[number], string> = {
    soul: 'Soul',
    body: 'Body',
    seva: 'Seva',
    reading: 'Reading',
    hearing: 'Hearing',
  };
  const cx = 135;
  const cy = 115;
  const maxR = 76;

  const pointAt = (index: number, pct: number) => {
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / keys.length;
    const r = (Math.max(0, Math.min(100, pct)) / 100) * maxR;
    return [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r] as const;
  };

  const rings = [25, 50, 75, 100];
  const dataPoints = keys.map((k, idx) => pointAt(idx, dimensions[k] ?? 0));
  const polygonPoints = dataPoints.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const hasAny = keys.some((k) => dimensions[k] !== null);

  return (
    <div className="card" data-testid={testId}>
      <h3>{title}</h3>
      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <svg width="270" height="230" viewBox="0 0 270 230" role="img" aria-label={title}>
          {rings.map((ring) => {
            const pts = keys.map((_, idx) => pointAt(idx, ring).map((n) => n.toFixed(1)).join(',')).join(' ');
            return <polygon key={ring} points={pts} fill="none" stroke="var(--chart-grid)" strokeWidth="1" />;
          })}
          {keys.map((_, idx) => {
            const [x, y] = pointAt(idx, 100);
            return <line key={idx} x1={cx} y1={cy} x2={x} y2={y} stroke="var(--chart-grid)" strokeWidth="1" />;
          })}
          {hasAny && (
            <polygon
              points={polygonPoints}
              fill="var(--chart-area)"
              stroke="var(--chart-gold)"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
          )}
          {hasAny && dataPoints.map(([x, y], idx) => (
            <circle key={keys[idx]} cx={x} cy={y} r="4" fill="var(--chart-teal)" stroke="var(--chart-dot-stroke)" strokeWidth="1.5" />
          ))}
          {keys.map((k, idx) => {
            const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / keys.length;
            const lx = cx + Math.cos(angle) * (maxR + 24);
            const ly = cy + Math.sin(angle) * (maxR + 18);
            const val = dimensions[k];
            return (
              <text
                key={k}
                x={lx}
                y={ly}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize="13"
                fontWeight="600"
                fill="currentColor"
              >
                {labels[k]} {val === null ? '—' : `${Math.round(val)}%`}
              </text>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export function TrendAreaChart({
  title,
  points,
  testId,
}: {
  title: string;
  points: readonly { label: string; value: number | null }[];
  testId: string;
}) {
  const width = 460;
  const height = 160;
  const padX = 24;
  const padTop = 20;
  const padBottom = 28;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;

  const coords = points.map((pt, idx) => {
    const x = points.length <= 1 ? padX + plotW / 2 : padX + (idx / (points.length - 1)) * plotW;
    const val = pt.value === null ? null : Math.max(0, Math.min(100, pt.value));
    const y = val === null ? null : padTop + plotH - (val / 100) * plotH;
    return { ...pt, x, y, val };
  });

  const validCoords = coords.filter((c): c is typeof c & { y: number; val: number } => c.y !== null && c.val !== null);
  const linePath = validCoords.map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
  const areaPath = validCoords.length >= 2
    ? `${linePath} L ${validCoords[validCoords.length - 1]!.x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${validCoords[0]!.x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
    : '';

  return (
    <div className="card" data-testid={testId}>
      <h3>{title}</h3>
      {validCoords.length === 0 ? (
        <p className="muted">No scored cards recorded yet.</p>
      ) : (
        <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label={title}>
          <defs>
            <linearGradient id="adminTrendGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-gold)" stopOpacity="0.38" />
              <stop offset="100%" stopColor="var(--chart-gold)" stopOpacity="0.02" />
            </linearGradient>
          </defs>
          {[0, 50, 100].map((tick) => {
            const y = padTop + plotH - (tick / 100) * plotH;
            return (
              <line
                key={tick}
                x1={padX}
                y1={y}
                x2={width - padX}
                y2={y}
                stroke="var(--chart-grid)"
                strokeDasharray={tick === 50 ? '3 3' : undefined}
                strokeWidth="1"
              />
            );
          })}
          {areaPath && <path d={areaPath} fill="url(#adminTrendGrad)" />}
          {linePath && <path d={linePath} fill="none" stroke="var(--chart-gold)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />}
          {coords.map((c) => (
            <g key={c.label}>
              {c.y !== null && c.val !== null && (
                <>
                  <circle cx={c.x} cy={c.y} r="4" fill="var(--chart-teal)" stroke="var(--chart-dot-stroke)" strokeWidth="1.5" />
                  <text x={c.x} y={c.y - 8} textAnchor="middle" fontSize="13" fontWeight="600" fill="currentColor">
                    {Math.round(c.val)}%
                  </text>
                </>
              )}
              <text x={c.x} y={height - 8} textAnchor="middle" fontSize="13" fill="var(--muted)">
                {c.label}
              </text>
            </g>
          ))}
        </svg>
      )}
    </div>
  );
}
