interface ScoreGaugeProps {
  score: number;
  label: string;
  size?: 'sm' | 'lg';
}

function getColors(score: number) {
  if (score >= 80) return { stroke: '#10B981', text: 'text-emerald-600' };
  if (score >= 60) return { stroke: '#F59E0B', text: 'text-amber-500' };
  return { stroke: '#F43F5E', text: 'text-rose-500' };
}

export function getScoreLabel(score: number): string {
  if (score >= 85) return 'Excellent';
  if (score >= 70) return 'Good';
  if (score >= 55) return 'Developing';
  if (score >= 40) return 'Needs Practice';
  return 'Beginning';
}

export default function ScoreGauge({ score, label, size = 'lg' }: ScoreGaugeProps) {
  const { stroke, text } = getColors(score);
  const isLg = size === 'lg';
  const dim = isLg ? 140 : 84;
  const r = isLg ? 56 : 33;
  const c = dim / 2;
  const circumference = 2 * Math.PI * r;
  const dashOffset = circumference * (1 - Math.min(100, Math.max(0, score)) / 100);

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative" style={{ width: dim, height: dim }}>
        <svg width={dim} height={dim} className="-rotate-90" aria-hidden="true">
          <circle cx={c} cy={c} r={r} fill="none" stroke="#E2E8F0" strokeWidth={isLg ? 12 : 8} />
          <circle
            cx={c}
            cy={c}
            r={r}
            fill="none"
            stroke={stroke}
            strokeWidth={isLg ? 12 : 8}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            style={{ transition: 'stroke-dashoffset 1s ease-in-out' }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className={`font-bold leading-none ${isLg ? 'text-3xl' : 'text-xl'} ${text}`}>
            {score}
          </span>
          {isLg && <span className="text-xs text-slate-400 mt-0.5">/100</span>}
        </div>
      </div>
      <div className="text-center">
        <p className={`font-medium text-slate-700 ${isLg ? 'text-base' : 'text-sm'}`}>{label}</p>
        {isLg && (
          <p className={`text-sm font-semibold ${text}`}>{getScoreLabel(score)}</p>
        )}
      </div>
    </div>
  );
}
