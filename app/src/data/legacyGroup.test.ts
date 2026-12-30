import { describe, expect, it } from 'vitest';
import { groupLabel, LEGACY_GROUP_NAMES } from './calisthenics';

describe('legacy group names', () => {
  it('maps saved old running drill names to the current names', () => {
    const olds = Object.keys(LEGACY_GROUP_NAMES);
    expect(olds).toHaveLength(2);
    expect(groupLabel(olds[0])).toBe('Running Drill 1');
    expect(groupLabel(olds[1])).toBe('Running Drill 2');
  });

  it('leaves other names unchanged', () => {
    expect(groupLabel('Preparation Drill')).toBe('Preparation Drill');
  });
});
