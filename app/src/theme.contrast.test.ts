// Requirement 2.3, 2.4, 2.5: Fresh_Palette in one place, text contrast, coral only for shapes, no hex in .tsx.
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PALETTE as P, contrast } from './theme';

const HERE = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(join(HERE, 'styles.css'), 'utf8');
const root = css.slice(css.indexOf(':root {'), css.indexOf('color-scheme'));

const kebab = (k: string) => k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());

describe('Fresh palette', () => {
  it('styles.css :root variables match theme.ts', () => {
    for (const [k, v] of Object.entries(P)) {
      if (k === 'accentInk') continue; // --accent-ink
      const name = '--' + kebab(k);
      const m = root.match(new RegExp(name + ':\\s*(#[0-9a-fA-F]{6})\\b'));
      expect(m, name).not.toBeNull();
      expect(m![1].toLowerCase(), name).toBe(v);
    }
    expect(root).toMatch(/--accent-ink:\s*#ffffff/);
  });

  it('normal text meets 4.5:1 on every background it is used on', () => {
    const textColors = [P.text, P.muted, P.label, P.accentText, P.doneText, P.goldText, P.danger];
    const backgrounds = [P.bg, P.card];
    for (const fg of textColors) for (const bg of backgrounds) expect(contrast(fg, bg), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    // tinted surfaces
    for (const fg of [P.text, P.accentText, P.doneText]) expect(contrast(fg, P.accentTint), `${fg} on mint`).toBeGreaterThanOrEqual(4.5);
    for (const fg of [P.text, P.goldText]) expect(contrast(fg, P.goldTint), `${fg} on gold tint`).toBeGreaterThanOrEqual(4.5);
    expect(contrast(P.doneText, P.doneTint)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(P.text, P.fill)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(P.muted, P.fill)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(P.accentText, P.fill)).toBeGreaterThanOrEqual(4.5);
    // dark chip and filled surfaces
    expect(contrast(P.bg, P.chip)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(P.doneInk, P.done)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(P.text, P.coral)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(P.card, P.danger)).toBeGreaterThanOrEqual(4.5);
  });

  it('large bold text on the teal button meets 3:1', () => {
    expect(contrast(P.accentInk, P.accent)).toBeGreaterThanOrEqual(3);
    expect(css).toMatch(/button\.primary \{[^}]*font-size: 1\.15rem/); // 18.4px bold, large text
  });

  it('coral and gold are never used as text colors', () => {
    expect(css).not.toMatch(/[^-]color:\s*var\(--(coral|gold)\)/);
    expect(css).not.toMatch(/[^-]color:\s*var\(--done\)/);
    expect(P.coral).toBe(P.gold);
  });

  it('styles.css has no hex colors outside :root', () => {
    const rest = css.slice(css.indexOf('color-scheme'));
    expect(rest.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).toEqual([]);
  });

  it('.tsx files contain no hex colors', () => {
    const bad: string[] = [];
    const walk = (dir: string) => {
      for (const n of readdirSync(dir)) {
        const p = join(dir, n);
        if (statSync(p).isDirectory()) walk(p);
        else if (p.endsWith('.tsx') && /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b(?![0-9a-zA-Z-])/.test(readFileSync(p, 'utf8').replace(/&#\d+;/g, ''))) bad.push(p);
      }
    };
    walk(HERE);
    expect(bad).toEqual([]);
  });
});
