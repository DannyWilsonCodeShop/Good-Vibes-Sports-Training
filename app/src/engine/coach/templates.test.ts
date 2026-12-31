import { describe, expect, it } from 'vitest';
import { buildProgram } from './program';
import { answersSummary, explainProgramTemplate, explainWeekTemplate, guardExplanation, hasBanned, hasOutcome, intakeToProfile, programFacts, weekFacts, wordCount } from './templates';
import { defaultProfile } from './types';

const profile = { ...defaultProfile(4), goals: ['strength', 'run'] as const, minutes: 45 as const };
const prof = { ...profile, goals: [...profile.goals] };

describe('templates', () => {
  for (const choice of ['before', 'week1'] as const) {
    for (const len of [12, 26] as const) {
      it(`program and week text is short, clean and grounded (${len}, ${choice})`, () => {
        const { program, weeks } = buildProgram(prof, [], '2026-01-05', len, choice, 'p1');
        const pf = programFacts(program, weeks, prof);
        const pt = explainProgramTemplate(program, weeks, prof);
        expect(wordCount(pt)).toBeLessThanOrEqual(80);
        expect(hasBanned(pt)).toBe(false);
        expect(hasOutcome(pt)).toBe(false);
        expect(guardExplanation(pt, pf, 'FALLBACK')).toBe(pt);
        for (const w of weeks) {
          const wf = weekFacts(w, prof);
          const wt = explainWeekTemplate(w, prof);
          expect(wordCount(wt)).toBeLessThanOrEqual(80);
          expect(hasBanned(wt)).toBe(false);
          expect(hasOutcome(wt)).toBe(false);
          for (const l of wf.lines) expect(hasOutcome(l)).toBe(false);
          expect(guardExplanation(wt, wf, 'FALLBACK')).toBe(wt);
        }
      });
    }
  }

  it('describes the start date and training days', () => {
    const { program, weeks } = buildProgram(prof, [], '2026-01-05', 12, 'before', 'p1');
    const t = explainProgramTemplate(program, weeks, prof);
    expect(t).toContain('Your 12-week program starts Monday, January 5, with a Pre-test · Physical Fitness Test before week 1.');
    expect(t).toContain("You'll train 4 days a week");
  });
});

describe('intakeToProfile', () => {
  it('merges partial nested values over the base and keeps the rest', () => {
    const base = defaultProfile(3);
    const p = intakeToProfile(
      { level: { running: 'new' }, equipment: { gym: true }, sport: { basketball: true }, minutes: 60, note: 'hi' },
      base,
    );
    expect(p.level).toEqual({ ...base.level, running: 'new' });
    expect(p.equipment).toEqual({ ...base.equipment, gym: true });
    expect(p.sport).toEqual({ ...base.sport, basketball: true });
    expect(p.minutes).toBe(60);
    expect(p.note).toBe('hi');
    expect(p.goals).toEqual(base.goals);
    expect(intakeToProfile({}, base)).toEqual(base);
  });
});

describe('answersSummary', () => {
  it('lists what was understood', () => {
    const s = answersSummary({ goals: ['run'], days: [2, 0], minutes: 30, equipment: { gym: true, mat: false } });
    expect(s).toEqual(['Goals: running', 'Days: Mon, Wed', 'Time: 30 minutes', 'Equipment: gym']);
    expect(answersSummary({})).toEqual([]);
  });
});
