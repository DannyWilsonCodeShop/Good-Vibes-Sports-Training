/** The VYBE palette. Kept in sync with the CSS variables in styles.css (one name per color). */
export const PALETTE = {
  bg: '#0f172a',
  card: '#1e293b',
  line: '#334155',
  text: '#f1f5f9',
  muted: '#94a3b8',
  accent: '#7d27bd', // purple: actions, current step
  accentText: '#d2b7e6', // lavender: accent text on dark
  accentTint: '#2a1340',
  done: '#eb8121', // orange: done, gains, PR
  gold: '#d6b481', // achievements: level-up, streak, goal met, greeting
  goldTint: '#3a2f1d',
} as const;

function lum(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

/** WCAG contrast ratio between two hex colors. */
export function contrast(a: string, b: string): number {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
