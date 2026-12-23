/** The route drawn as a line (no map tiles), fitted to the box, start dot and current/end dot. */
export function RunRoute({ points, live = false, height = 160 }: { points: [number, number, number][]; live?: boolean; height?: number }) {
  const W = 320;
  const H = height;
  if (points.length < 2) {
    return (
      <div className="route empty" style={{ height }}>
        {live ? 'Your route draws here as you run' : 'No route recorded'}
      </div>
    );
  }
  const lat0 = points[0][0];
  const kx = Math.cos((lat0 * Math.PI) / 180); // longitude degrees shrink with latitude
  const xs = points.map((p) => p[1] * kx);
  const ys = points.map((p) => -p[0]);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const span = Math.max(maxX - minX, maxY - minY, 1e-5);
  const pad = 14;
  const s = Math.min((W - 2 * pad) / Math.max(maxX - minX, span * 0.2), (H - 2 * pad) / Math.max(maxY - minY, span * 0.2));
  const ox = (W - (maxX - minX) * s) / 2;
  const oy = (H - (maxY - minY) * s) / 2;
  const P = xs.map((x, i) => [ox + (x - minX) * s, oy + (ys[i] - minY) * s]);
  const d = P.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const end = P[P.length - 1];
  return (
    <svg className="route" viewBox={`0 0 ${W} ${H}`} style={{ height }} role="img" aria-label="Run route">
      <path d={d} fill="none" stroke="var(--accent)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={P[0][0]} cy={P[0][1]} r="6" fill="var(--bg)" stroke="var(--accent-text)" strokeWidth="3" />
      <circle cx={end[0]} cy={end[1]} r={live ? 8 : 7} fill="var(--done)" stroke="var(--accent-ink)" strokeWidth="2" />
    </svg>
  );
}
