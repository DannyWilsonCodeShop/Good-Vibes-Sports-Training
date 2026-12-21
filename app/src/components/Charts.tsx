import type { Point } from '../engine/progress';
import type { WeekStat } from '../engine/weekly';
import { fmtShort } from '../format';

const W = 340;
const H = 190;
const PAD = { l: 36, r: 16, t: 26, b: 26 };

function niceTicks(lo: number, hi: number): number[] {
  if (lo === hi) return [lo - 1, lo, lo + 1];
  const raw = (hi - lo) / 3;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const ticks: number[] = [];
  for (let v = Math.floor(lo / step) * step; v <= hi + step * 0.5; v += step) ticks.push(Math.round(v * 100) / 100);
  return ticks;
}

/** Dated line graph. X positions follow real dates, so gaps between workouts show. */
export function LineChart({ points, color = 'var(--accent)', label = 'var(--accent-text)', unit = '' }: { points: Point[]; color?: string; label?: string; unit?: string }) {
  if (points.length === 0) {
    return <div className="card center muted small" style={{ padding: 40 }}>No entries yet. Your graph starts with your first one.</div>;
  }
  const times = points.map((p) => Date.parse(p.date.length === 10 ? `${p.date}T12:00:00` : p.date));
  const t0 = Math.min(...times);
  const t1 = Math.max(...times);
  const ticks = niceTicks(Math.min(...points.map((p) => p.value)), Math.max(...points.map((p) => p.value)));
  const lo = ticks[0];
  const hi = ticks[ticks.length - 1];
  const pw = W - PAD.l - PAD.r;
  const ph = H - PAD.t - PAD.b;
  const x = (t: number) => PAD.l + (t1 === t0 ? pw / 2 : ((t - t0) / (t1 - t0)) * pw);
  const y = (v: number) => PAD.t + ph - ((v - lo) / (hi - lo || 1)) * ph;
  const xy = points.map((p, i) => [x(times[i]), y(p.value)] as const);
  const line = xy.map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join(' ');
  const last = xy[xy.length - 1];
  const labelIdx = [...new Set([0, Math.round((points.length - 1) / 2), points.length - 1])];

  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Progress graph">
      {ticks.map((v) => (
        <g key={v}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeDasharray="3 4" />
          <text x={PAD.l - 6} y={y(v) + 4} fontSize="10" fill="var(--muted)" textAnchor="end">
            {v}
          </text>
        </g>
      ))}
      {xy.length > 1 && <polygon points={`${xy[0][0]},${PAD.t + ph} ${line} ${last[0]},${PAD.t + ph}`} fill={color} fillOpacity="0.18" />}
      <polyline points={line} fill="none" stroke={color} strokeWidth="3" strokeLinejoin="round" />
      <circle cx={last[0]} cy={last[1]} r="6" fill={color} />
      <text x={Math.min(last[0], W - PAD.r)} y={Math.max(14, last[1] - 12)} fontSize="13" fontWeight="800" fill={label} textAnchor="end">
        {points[points.length - 1].value}
        {unit}
      </text>
      {labelIdx.map((i) => (
        <text key={i} x={xy[i][0]} y={H - 8} fontSize="10" fill="var(--muted)" textAnchor={i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'}>
          {fmtShort(points[i].date)}
        </text>
      ))}
    </svg>
  );
}

/** Workouts per week with the goal line. Weeks that met the goal are orange. */
export function WeekBars({ stats }: { stats: WeekStat[] }) {
  const max = Math.max(...stats.map((s) => Math.max(s.count, s.goal)), 1);
  const pw = W - PAD.l - PAD.r;
  const ph = H - PAD.t - PAD.b;
  const bw = pw / stats.length;
  const y = (v: number) => PAD.t + ph - (v / max) * ph;
  const goal = stats[stats.length - 1].goal;
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Workouts per week">
      <line x1={PAD.l} x2={W - PAD.r} y1={y(goal)} y2={y(goal)} stroke="var(--accent-text)" strokeDasharray="5 4" />
      <text x={PAD.l - 6} y={y(goal) + 4} fontSize="10" fill="var(--accent-text)" textAnchor="end">
        {goal}
      </text>
      {stats.map((s, i) => (
        <g key={s.start}>
          <rect
            x={PAD.l + i * bw + bw * 0.18}
            y={y(s.count)}
            width={bw * 0.64}
            height={Math.max(0, PAD.t + ph - y(s.count))}
            rx="4"
            fill={s.met ? 'var(--done)' : 'var(--accent)'}
            opacity={i === stats.length - 1 && !s.met ? 0.6 : 1}
          />
          {s.count > 0 && (
            <text x={PAD.l + i * bw + bw / 2} y={y(s.count) - 4} fontSize="10" fill="var(--text)" textAnchor="middle">
              {s.count}
            </text>
          )}
        </g>
      ))}
      {[0, Math.floor(stats.length / 2), stats.length - 1].map((i) => (
        <text key={i} x={PAD.l + i * bw + bw / 2} y={H - 8} fontSize="10" fill="var(--muted)" textAnchor="middle">
          {fmtShort(stats[i].start)}
        </text>
      ))}
    </svg>
  );
}

export function Sparkline({ values, color = 'var(--accent-text)' }: { values: number[]; color?: string }) {
  if (values.length < 2) return <svg width="80" height="28" />;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * 76 + 2).toFixed(1)},${(26 - ((v - lo) / (hi - lo || 1)) * 24).toFixed(1)}`).join(' ');
  return (
    <svg width="80" height="28" aria-hidden="true">
      <polyline points={pts} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}
