/** The Fresh palette. Kept in sync with the CSS variables in styles.css (one name per color). */
export const PALETTE = {
  bg: '#ffffff',
  card: '#ffffff',
  line: '#eef0f2', // dividers
  border: '#d9dce1', // borders, inactive outlines (not text)
  text: '#1e293b', // navy ink
  muted: '#5b6472', // secondary text
  label: '#6b7280', // label text
  icon: '#9aa1ac', // inactive icons (not text)
  fill: '#f1f2f4',
  accent: '#0fa3a3', // teal: actions, current step (accentInk on it for large bold text only)
  accentInk: '#ffffff',
  accentText: '#0a7a7a', // teal used as text
  accentTint: '#e7f7f5', // mint
  coral: '#ff7a59', // shapes only, never text
  done: '#0fa3a3', // fills and dots
  doneInk: '#1e293b',
  doneTint: '#e7f7f5',
  doneText: '#0a7a7a',
  gold: '#ff7a59', // shapes only
  goldText: '#0a7a7a',
  goldTint: '#fff1ed',
  chip: '#1e293b', // navy
  danger: '#b91c1c',
} as const;
/** Status bar: dark text on the white background (matches UIStatusBarStyleDarkContent in Info.plist). */
export const STATUS_BAR = { style: 'dark-content', background: PALETTE.bg } as const;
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
