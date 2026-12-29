import { describe, expect, it } from 'vitest';
import { isValidPrefix, isValidSk, validateWrite } from './validate';

describe('isValidSk', () => {
  it('accepts the known item types', () => {
    expect(isValidSk('SETTINGS')).toBe(true);
    expect(isValidSk('PLANS')).toBe(true);
    expect(isValidSk('SESSION#2027-01-20T15:04:05.123Z#3f2a-11')).toBe(true);
    expect(isValidSk('JUMPHT#2027-01-20#abc-1')).toBe(true);
    expect(isValidSk('BODYWT#2027-01-20#abc-1')).toBe(true);
    expect(isValidSk('BODYWT#2027-01#abc')).toBe(false);
  });
  it('rejects anything else', () => {
    expect(isValidSk('USER#someone')).toBe(false);
    expect(isValidSk('SESSION#')).toBe(false);
    expect(isValidSk('SESSION#2027-01-20#id with space')).toBe(false);
    expect(isValidSk(42)).toBe(false);
  });
});

describe('validateWrite', () => {
  const good = { sk: 'SETTINGS', updatedAt: 1, data: { unit: 'lb' } };
  it('accepts a valid batch', () => {
    expect(validateWrite({ items: [good] })).toMatchObject({ ok: true });
  });
  it('accepts tombstones without data', () => {
    expect(validateWrite({ items: [{ sk: 'JUMPHT#2027-01-20#a', updatedAt: 5, deleted: true }] })).toMatchObject({ ok: true });
  });
  it('rejects bad shapes', () => {
    expect(validateWrite(null).ok).toBe(false);
    expect(validateWrite({ items: [] }).ok).toBe(false);
    expect(validateWrite({ items: [{ ...good, updatedAt: 'x' }] }).ok).toBe(false);
    expect(validateWrite({ items: [{ sk: 'SETTINGS', updatedAt: 1 }] }).ok).toBe(false);
    expect(validateWrite({ items: [good, good] }).ok).toBe(false);
  });
  it('limits batch and item size', () => {
    const many = Array.from({ length: 26 }, (_, i) => ({ sk: `JUMPHT#2027-01-20#a${i}`, updatedAt: 1, data: {} }));
    expect(validateWrite({ items: many }).ok).toBe(false);
    expect(validateWrite({ items: [{ ...good, data: { s: 'x'.repeat(100_001) } }] }).ok).toBe(false);
  });
});

describe('coach, test, check-in and photo items', () => {
  it('accepts the new sort keys', () => {
    for (const sk of [
      'COACH#PROFILE',
      'COACH#PROGRAM',
      'COACH#WEEK#3f2a-11#01',
      'PTTEST#2027-01-20#abc-1',
      'CHECKIN#2027-01-18',
      'PHOTO#2027-01-20#abc-1',
    ]) {
      expect(isValidSk(sk)).toBe(true);
    }
  });
  it('rejects malformed new keys', () => {
    for (const sk of [
      'COACH#',
      'COACH#OTHER',
      'COACH#WEEK#p1#1',
      'COACH#WEEK#p1',
      'COACH#WEEK##01',
      'PTTEST#2027-13-20#a',
      'PTTEST#2027-01-32#a',
      'PTTEST#2027-01-20',
      'CHECKIN#2027-01',
      'CHECKIN#2027-01-18#x',
      'PHOTO#2027-01-20#bad id',
    ]) {
      expect(isValidSk(sk)).toBe(false);
    }
  });
  it('requires object data', () => {
    expect(validateWrite({ items: [{ sk: 'COACH#PROFILE', updatedAt: 1, data: [1] }] }).ok).toBe(false);
    expect(validateWrite({ items: [{ sk: 'CHECKIN#2027-01-18', updatedAt: 1, data: 'x' }] }).ok).toBe(false);
    expect(validateWrite({ items: [{ sk: 'COACH#PROFILE', updatedAt: 1, data: { v: 1 } }] }).ok).toBe(true);
  });
  it('enforces 4 KB for COACH# and 2 KB for the others', () => {
    const big = (n: number) => ({ s: 'x'.repeat(n) });
    expect(validateWrite({ items: [{ sk: 'COACH#PROGRAM', updatedAt: 1, data: big(3_900) }] }).ok).toBe(true);
    expect(validateWrite({ items: [{ sk: 'COACH#PROGRAM', updatedAt: 1, data: big(4_100) }] }).ok).toBe(false);
    expect(validateWrite({ items: [{ sk: 'PTTEST#2027-01-20#a', updatedAt: 1, data: big(1_900) }] }).ok).toBe(true);
    expect(validateWrite({ items: [{ sk: 'PHOTO#2027-01-20#a', updatedAt: 1, data: big(2_100) }] }).ok).toBe(false);
    expect(validateWrite({ items: [{ sk: 'CHECKIN#2027-01-18', updatedAt: 1, data: big(2_100) }] }).ok).toBe(false);
  });
  it('accepts tombstones and read prefixes', () => {
    expect(validateWrite({ items: [{ sk: 'PHOTO#2027-01-20#a', updatedAt: 5, deleted: true }] }).ok).toBe(true);
    for (const p of ['COACH#', 'COACH#WEEK#p1#', 'PTTEST#', 'CHECKIN#', 'PHOTO#']) expect(isValidPrefix(p)).toBe(true);
  });
});

describe('isValidPrefix', () => {
  it('allows item-type prefixes only', () => {
    expect(isValidPrefix('SESSION#')).toBe(true);
    expect(isValidPrefix('SESSION#2027-01')).toBe(true);
    expect(isValidPrefix('USER#')).toBe(false);
    expect(isValidPrefix('')).toBe(false);
  });
});
