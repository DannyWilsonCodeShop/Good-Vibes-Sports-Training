import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { photoKey, isOwnKey, SUB_RE } from './photo-keys';

const RUNS = { numRuns: 200 };
const subArb = fc.stringMatching(/^[A-Za-z0-9-]{1,64}$/);
const idArb = fc.uuid({ version: [1, 2, 3, 4, 5] });

describe('Feature: ai-training-guide, Property 11: Photo links stay inside the caller\'s area', () => {
  it('own key accepted', () => {
    fc.assert(
      fc.property(subArb, idArb, (sub, id) => {
        expect(isOwnKey(sub, photoKey(sub, id))).toBe(true);
      }),
      RUNS,
    );
  });

  it('mutated or foreign keys rejected', () => {
    const mutations: ((sub: string, id: string, other: string, s: string) => string)[] = [
      (_sub, id, other) => photoKey(other, id),
      (sub, id) => `photos/${sub}/../${sub}/${id}.jpg`,
      (sub, id) => `photos/${sub}/${id}/../${id}.jpg`,
      (sub, id) => `photos/../photos/${sub}/${id}.jpg`,
      (sub, id) => `Photos/${sub}/${id}.jpg`,
      (sub, id) => `/photos/${sub}/${id}.jpg`,
      (sub, id) => `x/photos/${sub}/${id}.jpg`,
      (sub, id) => `photo/${sub}/${id}.jpg`,
      (sub, id) => `photos/${sub}/${id}.jpeg`,
      (sub, id) => `photos/${sub}/${id}.png`,
      (sub, id) => `photos/${sub}/${id}.JPG`,
      (sub, id) => `photos/${sub}/${id}.Jpg`,
      (sub, id) => `photos/${sub}/${id}.jpg/`,
      (sub, id) => `photos/${sub}/${id}.jpg?x=1`,
      (sub, id) => `photos/${sub}/${id}.jpg#a`,
      (sub, id) => `photos/${sub}/${id}.jpg.jpg`,
      (sub, id) => `photos/${sub}//${id}.jpg`,
      (sub, id) => `photos/${sub}/${id}.jpg `,
      (sub, id) => ` photos/${sub}/${id}.jpg`,
      (sub, id) => `photos/${sub}/${id}.jpg\n`,
      (sub, id) => `photos/${sub}/${id}`,
      (sub, id) => `photos/${sub}/${id}%2ejpg`,
      (sub, id) => `photos/${sub}%2f${id}.jpg`,
      (sub, id) => `photos/${sub}/%2e%2e/${id}.jpg`,
      (sub, id) => `photos/${sub}/sub/${id}.jpg`,
      (sub, id) => `photos/${sub}/${id.slice(1)}.jpg`,
      (sub, id) => `photos/${sub}/${id}0.jpg`,
      (sub, _id, _o, s) => `photos/${sub}/${s}.jpg`,
      (_sub, _id, _o, s) => s,
    ];
    fc.assert(
      fc.property(subArb, idArb, subArb, fc.string(), fc.nat(mutations.length - 1), (sub, id, other, s, i) => {
        const key = mutations[i](sub, id, other, s);
        fc.pre(key !== photoKey(sub, id));
        expect(isOwnKey(sub, key)).toBe(false);
      }),
      { numRuns: 500 },
    );
  });

  it('another user\'s key is rejected', () => {
    fc.assert(
      fc.property(subArb, subArb, idArb, (a, b, id) => {
        fc.pre(a !== b);
        expect(isOwnKey(a, photoKey(b, id))).toBe(false);
      }),
      RUNS,
    );
  });

  it('invalid subs are rejected', () => {
    const badSub = fc.oneof(
      fc.string().filter((s) => !SUB_RE.test(s)),
      fc.constantFrom('', '..', 'a/b', 'a/../b', 'a b', 'a%2fb', 'a.b', '*', 'a'.repeat(65)),
      fc.anything().filter((v) => typeof v !== 'string'),
    );
    // Generated values may have no usable toString (e.g. {"toString":undefined}).
    // Fall back to a placeholder containing '!' so it can never be a valid key.
    const safeText = (v: unknown): string => {
      try {
        return String(v);
      } catch {
        return '!unprintable!';
      }
    };
    fc.assert(
      fc.property(badSub, idArb, (sub, id) => {
        expect(isOwnKey(sub, `photos/${safeText(sub)}/${id}.jpg`)).toBe(false);
        expect(isOwnKey(sub, photoKey('abc', id))).toBe(false);
      }),
      RUNS,
    );
  });

  it('regression: sub without toString does not throw', () => {
    const sub = { toString: undefined };
    expect(isOwnKey(sub, 'photos/!unprintable!/x.jpg')).toBe(false);
  });
});
