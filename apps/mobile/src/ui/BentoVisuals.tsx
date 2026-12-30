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
}: {
  percentage: number | null;
  label?: string;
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
        aria-label={percentage === null ? `${label} score: provisional, official chart pending` : `${label} score: ${clamped}%`}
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
          {percentage === null ? 'Provisional score' : 'Weekly dimension'}
        </span>
      </div>
    </div>
  );
}
