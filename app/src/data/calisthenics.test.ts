import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CALI_DRILLS, caliExerciseForKey } from './calisthenics';
import { STRETCH_BY_KEY } from './exercises';
const BANNED = /\b(heal\w*|prevent\w*|injur\w*|burn\w*|fat|lose|health\w*|guarantee\w*|results?|cure\w*|relie\w*|boost\w*|improv\w*|medical|doctor|rehab\w*|pain\w*|therapy)\b/i;
describe('calisthenics data', () => {
  const all = CALI_DRILLS.flatMap((d) => d.exercises);
  it('has the eight drills in order with 10 / 5 / 3 / 3 / 5 / 5 / 10 / 5 exercises', () => {
    expect(CALI_DRILLS.map((d) => d.id)).toEqual(['prep', 'hsd', 'mmd1', 'mmd2', 'cd1', 'cd2', 'cd3', 'recovery']);
    expect(CALI_DRILLS.map((d) => d.exercises.length)).toEqual([10, 5, 3, 3, 5, 5, 10, 5]);
    expect(all).toHaveLength(46);
  });
  it('has cadences from the manual', () => {
    const prep = CALI_DRILLS[0].exercises;
    expect(prep.map((e) => e.cadence)).toEqual(['Slow', 'Slow', 'Moderate', 'Slow', 'Slow', 'Slow', 'Slow', 'Slow', 'Slow', 'Moderate']);
    expect(CALI_DRILLS[1].exercises.every((e) => e.cadence === 'Slow')).toBe(true);
    expect(CALI_DRILLS[4].exercises.every((e) => e.cadence === 'Moderate')).toBe(true);
  });
  it('gives every exercise focus, why, how and tips', () => {
    for (const e of all) {
      expect(e.focus.length, e.name).toBeGreaterThanOrEqual(2);
      expect(e.focus.length, e.name).toBeLessThanOrEqual(4);
      expect(e.why.trim(), e.name).not.toBe('');
      expect(e.how.length, e.name).toBeGreaterThan(0);
      expect(e.tips.length, e.name).toBeGreaterThanOrEqual(2);
      expect(e.tips.length, e.name).toBeLessThanOrEqual(4);
    }
    for (const d of CALI_DRILLS) for (const t of [d.name, d.blurb, d.purpose, d.reps]) expect(t.trim(), d.id).not.toBe('');
  });
  it('keeps keys unique and art keys unique except rear-lunge and single-leg-over', () => {
    expect(new Set(all.map((e) => e.key)).size).toBe(all.length);
    const counts = new Map<string, number>();
    for (const e of all) counts.set(e.art, (counts.get(e.art) ?? 0) + 1);
    const shared = [...counts].filter(([, n]) => n > 1).map(([k]) => k);
    expect(shared.sort()).toEqual(['rear-lunge', 'single-leg-over']);
    expect(counts.get('push-ups')).toBe(1); // reuses the strength push-up picture
  });
  it('gives the running drill exercises their keys, art and cues', () => {
    expect(caliExerciseForKey('hsd:single-leg-over')?.art).toBe('single-leg-over');
    expect(CALI_DRILLS[1].exercises.map((e) => e.art)).toEqual(['lateral-leg-raise', 'medial-leg-raise', 'bent-leg-lateral-raise', 'single-leg-tuck', 'single-leg-over']);
    expect(CALI_DRILLS[2].exercises.map((e) => e.key)).toEqual(['mmd1:verticals', 'mmd1:laterals', 'mmd1:shuttle-sprint']);
    expect(CALI_DRILLS[3].exercises.map((e) => e.key)).toEqual(['mmd2:power-skip', 'mmd2:crossovers', 'mmd2:crouch-run']);
    for (const e of [...CALI_DRILLS[2].exercises, ...CALI_DRILLS[3].exercises]) expect(e.cue, e.key).toMatch(/25 yards/);
    expect(all.filter((e) => e.cue)).toHaveLength(6);
  });
  it('has every picture on disk or in the to-create list', () => {
    const md = readFileSync(new URL('../../../.kiro/specs/app-update-feedback/calisthenics-images.md', import.meta.url), 'utf8');
    const section = md.slice(md.indexOf('# Running and movement drills'));
    const toCreate = [...section.matchAll(/^\| `([a-z0-9-]+)` \|/gm)].map((m) => m[1]);
    expect(toCreate).toHaveLength(10);
    for (const e of all) {
      const onDisk = ['start', 'end'].every((p) => existsSync(new URL(`../../public/exercises/${e.art}-${p}.png`, import.meta.url)));
      expect(onDisk || toCreate.includes(e.art), e.art).toBe(true);
    }
  });
  it('maps recovery items to the guided stretches', () => {
    for (const e of CALI_DRILLS[7].exercises) expect(STRETCH_BY_KEY[e.key.split('~')[0]]).toBeDefined();
    expect(caliExerciseForKey('prep:rower')?.name).toBe('Rower');
    expect(caliExerciseForKey('nope')).toBeUndefined();
  });
  it('uses no health claims, medical advice or promised results', () => {
    for (const d of CALI_DRILLS) {
      for (const t of [d.name, d.blurb, d.purpose, d.reps]) expect(t).not.toMatch(BANNED);
      for (const e of d.exercises) for (const t of [e.name, e.why, e.cue ?? '', ...e.focus, ...e.how, ...e.tips]) expect(t).not.toMatch(BANNED);
    }
  });
});
