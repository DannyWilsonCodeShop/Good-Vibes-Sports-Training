import { describe, expect, it } from 'vitest';
import { reminderText } from './testReminders';

describe('Physical Fitness Test reminder copy', () => {
  it('uses the Benchmark label for the persisted mid milestone', () => {
    expect(reminderText({ date: '2027-06-01', hour: 8, kind: 'mid', when: 'day', testDate: '2027-06-01' })).toEqual({
      title: 'Physical Fitness Test today',
      body: 'Benchmark test · Physical Fitness Test is scheduled for today: push-ups, sit-ups and a 2-mile run.',
    });
  });

  it('uses the full Pre-test milestone label the day before', () => {
    expect(reminderText({ date: '2027-01-01', hour: 8, kind: 'pre', when: 'eve', testDate: '2027-01-02' })).toEqual({
      title: 'Physical Fitness Test tomorrow',
      body: 'Pre-test · Physical Fitness Test is scheduled for tomorrow: push-ups, sit-ups and a 2-mile run.',
    });
  });
});
