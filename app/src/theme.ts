/** The VYBE palette. Kept in sync with the CSS variables in styles.css (one name per color). */
export const PALETTE = {
  bg: '#fbf5ea', // warm cream
  card: '#ffffff',
  line: '#eadfc9',
  text: '#241b3a',
  muted: '#6f6553',
  accent: '#7d27bd', // purple: actions, current step (white text on it)
  accentText: '#6a1fa3', // purple used as text
  accentTint: '#f1e7fa',
  done: '#eb8121', // orange: fills and dots (done, gains, PR)
  doneText: '#a8530a', // orange used as text
  gold: '#d6b481', // fills and borders: level-up, streak, goal met
  goldText: '#8a6414', // gold used as text
  goldTint: '#f5ead6',
  chip: '#241b3a', // dark chip behind the logo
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
