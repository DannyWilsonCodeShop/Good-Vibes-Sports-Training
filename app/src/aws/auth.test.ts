import { describe, expect, it } from 'vitest';
import { splitName, userFromClaims } from './auth';

describe('splitName', () => {
  it('splits first word and the rest', () => {
    expect(splitName('Ada Lovelace King')).toEqual({ firstName: 'Ada', lastName: 'Lovelace King' });
  });
  it('handles single word, blanks and undefined', () => {
    expect(splitName('Ada')).toEqual({ firstName: 'Ada', lastName: undefined });
    expect(splitName('  Ada   Lovelace ')).toEqual({ firstName: 'Ada', lastName: 'Lovelace' });
    expect(splitName('   ')).toEqual({ firstName: undefined, lastName: undefined });
    expect(splitName(undefined)).toEqual({ firstName: undefined, lastName: undefined });
  });
});

describe('userFromClaims', () => {
  it('prefers given_name and family_name', () => {
    const u = userFromClaims({ sub: 's', email: 'a@b.c', name: 'Old Name', given_name: 'Ada', family_name: 'Lovelace' });
    expect(u).toMatchObject({ sub: 's', email: 'a@b.c', firstName: 'Ada', lastName: 'Lovelace' });
  });
  it('falls back to splitting name when attributes are missing', () => {
    const u = userFromClaims({ sub: 's', email: 'a@b.c', name: 'Ada Lovelace' });
    expect(u).toMatchObject({ firstName: 'Ada', lastName: 'Lovelace' });
  });
  it('does not take last name from name when given_name is set without family_name', () => {
    const u = userFromClaims({ sub: 's', given_name: 'Ada', name: 'Ada' });
    expect(u.firstName).toBe('Ada');
    expect(u.lastName).toBeUndefined();
  });
  it('returns no names when none exist', () => {
    const u = userFromClaims({ sub: 's' });
    expect(u).toMatchObject({ email: '', firstName: undefined, lastName: undefined });
  });
});
