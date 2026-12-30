export function quartersFromPercentage(percentage: number | null): number | null {
  if (percentage === null || !Number.isFinite(percentage)) return null;
  if (percentage <= 0) return 0;
  return Math.max(1, Math.min(4, Math.round((percentage / 100) * 4)));
}

export function scoreTierLabel(percentage: number | null): { label: string; badgeClass: string } {
  if (percentage === null || !Number.isFinite(percentage)) {
    return { label: 'Unscored', badgeClass: 'badge--neutral' };
  }
  if (percentage >= 85) return { label: 'Excellent', badgeClass: 'badge--gold' };
  if (percentage >= 65) return { label: 'Good', badgeClass: 'badge--teal' };
  if (percentage >= 40) return { label: 'Needs attention', badgeClass: 'badge--gold' };
  return { label: 'Low', badgeClass: 'badge--neutral' };
}

export function QuarterBar({
  quartersFilled,
  tone = 'teal',
  label,
}: {
  quartersFilled: number | null;
  tone?: 'teal' | 'gold' | 'leaf';
  label: string;
}) {
  const filled = quartersFilled === null ? 0 : Math.max(0, Math.min(4, quartersFilled));
  const activeClass =
    tone === 'gold'
      ? 'quarter-bar__seg--gold'
      : tone === 'leaf'
        ? 'quarter-bar__seg--leaf'
        : 'quarter-bar__seg--active';

  return (
    <div
      className="quarter-bar"
      role="img"
      aria-label={quartersFilled === null ? `${label}: provisional, official chart pending` : `${label}: ${filled} of 4 quarters`}
    >
      {[0, 1, 2, 3].map((idx) => (
        <span
          key={idx}
          className={`quarter-bar__seg ${idx < filled ? activeClass : ''}`}
        />
      ))}
    </div>
  );
}

export function ScoreRing({
  percentage,
  label = 'Soul',
  subtitle,
}: {
  percentage: number | null;
  label?: string;
  subtitle?: string;
}) {
  const clamped = percentage === null ? 0 : Math.max(0, Math.min(100, percentage));
  const radius = 30;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / 100);

  return (
    <div className="row-wrap" style={{ alignItems: 'center', gap: '12px' }}>
      <svg
        width="76"
        height="76"
        viewBox="0 0 76 76"
        role="img"
        aria-label={percentage === null ? `${label} score: provisional, official chart pending` : `${label} score: ${Math.round(clamped)}%`}
      >
        <circle
          cx="38"
          cy="38"
          r={radius}
          fill="none"
          stroke="var(--border-subtle)"
          strokeWidth="8"
        />
        {percentage !== null && (
          <circle
            cx="38"
            cy="38"
            r={radius}
            fill="none"
            stroke="var(--gold-ring)"
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            transform="rotate(-90 38 38)"
          />
        )}
        <text
          x="38"
          y="43"
          textAnchor="middle"
          fontSize="16"
          fontWeight="600"
          fill="var(--ink)"
          style={{ fontFamily: 'var(--font-serif)', fontVariantNumeric: 'tabular-nums lining-nums' }}
        >
          {percentage === null ? '—' : `${Math.round(clamped)}%`}
        </text>
      </svg>
      <div className="stack-sm" style={{ gap: '2px' }}>
        <strong style={{ fontFamily: 'var(--font-serif)', fontSize: '1.125rem' }}>{label}</strong>
        <span className="caption">
          {subtitle ?? (percentage === null ? 'Provisional score' : 'Provisional · 25 pt scale')}
        </span>
      </div>
    </div>
  );
}

export function CategoryRadarChart({
  dimensions,
}: {
  dimensions: Readonly<Record<'soul' | 'body' | 'seva' | 'reading' | 'hearing', number | null>>;
}) {
  const keys = ['soul', 'body', 'seva', 'reading', 'hearing'] as const;
  const labels: Record<(typeof keys)[number], string> = {
    soul: 'Soul',
    body: 'Body',
    seva: 'Seva',
    reading: 'Reading',
    hearing: 'Hearing',
  };
  const cx = 120;
  const cy = 110;
  const maxR = 72;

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
    <div style={{ display: 'flex', justifyContent: 'center' }}>
      <svg
        width="240"
        height="220"
        viewBox="0 0 240 220"
        role="img"
        aria-label="Five-category Sadhana balance radar chart"
      >
        {rings.map((ring) => {
          const pts = keys.map((_, idx) => pointAt(idx, ring).map((n) => n.toFixed(1)).join(',')).join(' ');
          return (
            <polygon
              key={ring}
              points={pts}
              fill="none"
              stroke="var(--border-subtle)"
              strokeWidth="1"
            />
          );
        })}
        {keys.map((_, idx) => {
          const [x, y] = pointAt(idx, 100);
          return (
            <line
              key={idx}
              x1={cx}
              y1={cy}
              x2={x}
              y2={y}
              stroke="var(--border-subtle)"
              strokeWidth="1"
            />
          );
        })}
        {hasAny && (
          <polygon
            points={polygonPoints}
            fill="rgba(218, 178, 88, 0.28)"
            stroke="var(--gold-ring)"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        )}
        {hasAny && dataPoints.map(([x, y], idx) => (
          <circle
            key={keys[idx]}
            cx={x}
            cy={y}
            r="4"
            fill="var(--teal)"
            stroke="var(--surface)"
            strokeWidth="1.5"
          />
        ))}
        {keys.map((k, idx) => {
          const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / keys.length;
          const lx = cx + Math.cos(angle) * (maxR + 22);
          const ly = cy + Math.sin(angle) * (maxR + 18);
          const val = dimensions[k];
          return (
            <text
              key={k}
              x={lx}
              y={ly}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize="11"
              fontWeight="600"
              fill="var(--ink)"
            >
              {labels[k]} {val === null ? '—' : `${Math.round(val)}%`}
            </text>
          );
        })}
      </svg>
    </div>
  );
}

export function TrendAreaChart({
  points,
}: {
  points: readonly { label: string; value: number | null; meta?: string }[];
}) {
  const width = 320;
  const height = 140;
  const padX = 20;
  const padTop = 18;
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
    <svg
      viewBox={`0 0 ${width} ${height}`}
      style={{ width: '100%', height: 'auto', display: 'block' }}
      role="img"
      aria-label="8-week Sadhana percentage trend chart"
    >
      <defs>
        <linearGradient id="sadhanaTrendGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--gold-ring)" stopOpacity="0.45" />
          <stop offset="100%" stopColor="var(--gold-ring)" stopOpacity="0.02" />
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
            stroke="var(--border-subtle)"
            strokeDasharray={tick === 50 ? '3 3' : undefined}
            strokeWidth="1"
          />
        );
      })}
      {areaPath && <path d={areaPath} fill="url(#sadhanaTrendGrad)" />}
      {linePath && (
        <path
          d={linePath}
          fill="none"
          stroke="var(--gold-ring)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {coords.map((c) => (
        <g key={c.label}>
          {c.y !== null && c.val !== null && (
            <>
              <circle cx={c.x} cy={c.y} r="4" fill="var(--teal)" stroke="var(--surface)" strokeWidth="1.5" />
              <text
                x={c.x}
                y={c.y - 8}
                textAnchor="middle"
                fontSize="10"
                fontWeight="600"
                fill="var(--ink)"
              >
                {Math.round(c.val)}%
              </text>
            </>
          )}
          <text
            x={c.x}
            y={height - 8}
            textAnchor="middle"
            fontSize="9.5"
            fill="var(--muted)"
          >
            {c.label}
          </text>
        </g>
      ))}
    </svg>
  );
}
