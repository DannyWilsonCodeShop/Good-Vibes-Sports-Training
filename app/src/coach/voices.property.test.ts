// Feature: app-update-feedback, Property 18: Allowed voices and default
// **Validates: Requirements 18.5, 18.6**
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { ALLOWED_VOICES, DEFAULT_VOICE, allowedVoices, baseName, resolveVoice, type Voice } from './voices';

const OTHER = ['Alex', 'Fred', 'Victoria', 'Samantha2', 'Daniela', 'Tess', 'Zoe'];
const names = fc.constantFrom<string>(...ALLOWED_VOICES, ...OTHER);
const suffix = fc.constantFrom('', ' (Enhanced)', ' (Premium)');
const lang = fc.constantFrom('en-US', 'en-GB', 'en_IN', 'fr-FR', 'es-ES', 'de-DE');

const voiceArb: fc.Arbitrary<Voice> = fc
  .record({ base: names, suffix, lang, id: fc.integer({ min: 0, max: 40 }) })
  .map(({ base, suffix, lang, id }) => ({
    name: base + suffix,
    lang,
    voiceURI: `uri.${base}.${suffix.trim()}.${lang}.${id}`,
  }));
const listArb = fc.array(voiceArb, { maxLength: 30 });

const isEn = (v: Voice) => /^en/i.test(v.lang);
const q = (v: Voice) => (/premium/i.test(v.voiceURI + v.name) ? 0 : /enhanced/i.test(v.voiceURI + v.name) ? 1 : 2);
const isAllowedName = (n: string) => (ALLOWED_VOICES as readonly string[]).includes(n);

const savedArb = (list: Voice[]) =>
  fc.oneof(
    list.length ? fc.constantFrom(...list.map((v) => v.voiceURI)) : fc.constant(undefined),
    fc.constant('uri.not.in.list'),
    fc.constant(undefined),
  );

describe('Property 18: Allowed voices and default', () => {
  it('allowedVoices returns only allowed names, one per name, ordered, best quality', () => {
    fc.assert(
      fc.property(listArb, (list) => {
        const out = allowedVoices(list);
        const bases = out.map((v) => baseName(v));
        for (const v of out) {
          expect(isAllowedName(baseName(v))).toBe(true);
          expect(list.some((x) => x.voiceURI === v.voiceURI)).toBe(true);
        }
        expect(new Set(bases).size).toBe(bases.length);
        const ranks = bases.map((b) => ALLOWED_VOICES.indexOf(b as (typeof ALLOWED_VOICES)[number]));
        expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
        // every allowed English name present in the input is offered, with the best quality
        for (const n of ALLOWED_VOICES) {
          const cands = list.filter((v) => isEn(v) && baseName(v) === n);
          const got = out.find((v) => baseName(v) === n);
          if (!cands.length) expect(got).toBeUndefined();
          else expect(q(got!)).toBe(Math.min(...cands.map(q)));
        }
      }),
      { numRuns: 200 },
    );
  });

  it('resolveVoice: saved if allowed, else Tessa, else first allowed, else undefined', () => {
    fc.assert(
      fc.property(
        listArb.chain((list) => fc.tuple(fc.constant(list), savedArb(list))),
        ([list, saved]) => {
          const allowed = allowedVoices(list);
          const res = resolveVoice(saved, list);
          if (saved && allowed.some((v) => v.voiceURI === saved)) expect(res).toBe(saved);
          else if (allowed.some((v) => baseName(v) === DEFAULT_VOICE))
            expect(res).toBe(allowed.find((v) => baseName(v) === DEFAULT_VOICE)!.voiceURI);
          else expect(res).toBe(allowed[0]?.voiceURI);
        },
      ),
      { numRuns: 200 },
    );
  });
});
