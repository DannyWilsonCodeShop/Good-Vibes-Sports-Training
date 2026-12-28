import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { flowSeconds } from '../engine/yoga';
import { FULL_FLOW, POSE_BY_KEY, SHORT_FLOW, YOGA_POSES, type YogaStep } from './yoga';

const BANNED = /\b(heal\w*|cure\w*|relie\w*|reduce\w*|detox\w*|boost\w*|improv\w*|lose|lost|weight loss|guarantee\w*|results?|health\w*|medical|doctor|therapy|pain\w*|injur\w*|prevent\w*|burn\w*|stress\w*)\b/i;

function imageKeys(): string[] {
  const md = readFileSync(new URL('../../../.kiro/specs/app-update-feedback/calisthenics-images.md', import.meta.url), 'utf8');
  const yoga = md.slice(md.indexOf('# Yoga: 46 pictures'));
  return [...yoga.matchAll(/^\| `(yoga-[a-z0-9-]+)` \|/gm)].map((m) => m[1]);
}

describe('yoga poses', () => {
  it('has 46 poses with unique keys matching the image list', () => {
    expect(YOGA_POSES).toHaveLength(46);
    expect(new Set(YOGA_POSES.map((p) => p.key)).size).toBe(46);
    expect([...YOGA_POSES.map((p) => p.key)].sort()).toEqual([...imageKeys()].sort());
    expect(YOGA_POSES.every((p) => p.art === p.key)).toBe(true);
  });
  it('has the mirror flag from the image list', () => {
    const md = readFileSync(new URL('../../../.kiro/specs/app-update-feedback/calisthenics-images.md', import.meta.url), 'utf8');
    const yoga = md.slice(md.indexOf('# Yoga: 46 pictures'));
    for (const m of yoga.matchAll(/^\| `(yoga-[a-z0-9-]+)` \|.*\| (Yes|No) \|$/gm)) expect(POSE_BY_KEY[m[1]].mirror).toBe(m[2] === 'Yes');
  });
  it('has non-empty info and no claim words', () => {
    for (const p of YOGA_POSES) {
      expect(p.focus.length).toBeGreaterThanOrEqual(1);
      expect(p.focus.length).toBeLessThanOrEqual(4);
      expect(p.why.length).toBeGreaterThan(0);
      expect(p.how.length).toBeGreaterThanOrEqual(3);
      expect(p.how.length).toBeLessThanOrEqual(5);
      expect(p.tips.length).toBeGreaterThanOrEqual(2);
      expect(p.tips.length).toBeLessThanOrEqual(3);
      for (const text of [p.name, p.why, ...p.focus, ...p.how, ...p.tips]) expect(text, `${p.key}: ${text}`).not.toMatch(BANNED);
    }
  });
});

describe('yoga flows', () => {
  it('every step references an existing pose', () => {
    for (const st of [...FULL_FLOW, ...SHORT_FLOW]) expect(POSE_BY_KEY[st.pose], st.pose).toBeDefined();
  });
  it('has the target lengths', () => {
    expect(flowSeconds(FULL_FLOW)).toBeGreaterThanOrEqual(5220);
    expect(flowSeconds(FULL_FLOW)).toBeLessThanOrEqual(5580);
    expect(flowSeconds(SHORT_FLOW)).toBeGreaterThanOrEqual(1680);
    expect(flowSeconds(SHORT_FLOW)).toBeLessThanOrEqual(1920);
  });
  it('every short flow pose is in the full flow', () => {
    const full = new Set(FULL_FLOW.map((s) => s.pose));
    for (const st of SHORT_FLOW) expect(full.has(st.pose), st.pose).toBe(true);
  });
  it('full flow has twelve standing sequences, each followed by the vinyasa', () => {
    const vin = ['yoga-plank', 'yoga-low-plank', 'yoga-upward-dog', 'yoga-downward-dog'];
    const starts: number[] = [];
    FULL_FLOW.forEach((_, i) => {
      if (vin.every((k, j) => FULL_FLOW[i + j]?.pose === k && FULL_FLOW[i + j].sides === 1 && FULL_FLOW[i + j].seconds <= 10 && FULL_FLOW[i + j].seconds >= 5)) {
        // The warm-up rounds follow a halfway lift; standing vinyasas follow a standing pose.
        if (FULL_FLOW[i - 1] && FULL_FLOW[i - 1].pose !== 'yoga-halfway-lift' && FULL_FLOW[i + 3].seconds === 8 && FULL_FLOW[i].seconds === 6) starts.push(i);
      }
    });
    expect(starts).toHaveLength(12);
    const standing = ['low-lunge', 'high-lunge', 'warrior-1', 'warrior-2', 'reverse-warrior', 'triangle', 'revolved-triangle', 'chair', 'revolved-chair', 'side-angle', 'side-plank', 'warrior-3', 'standing-splits', 'half-moon'];
    const used = new Set(FULL_FLOW.map((s) => s.pose));
    for (const k of standing) expect(used.has(`yoga-${k}`), k).toBe(true);
    for (const st of FULL_FLOW) if (st.pose !== 'yoga-chair' && POSE_BY_KEY[st.pose].mirror) expect(st.sides).toBe(2);
  });
  it('holds the balance poses 30 s per side', () => {
    for (const k of ['yoga-tree', 'yoga-dancer', 'yoga-standing-leg-extension']) {
      const st = FULL_FLOW.find((s: YogaStep) => s.pose === k)!;
      expect(st).toMatchObject({ seconds: 30, sides: 2 });
    }
  });
  it('closes with corpse pose and three Oms', () => {
    const last = FULL_FLOW[FULL_FLOW.length - 1];
    expect(last).toMatchObject({ pose: 'yoga-easy-seat', seconds: 30, note: 'Om, three times', cue: 'Three closing Oms' });
    expect(FULL_FLOW.find((s) => s.pose === 'yoga-corpse')?.seconds).toBe(300);
  });
});
