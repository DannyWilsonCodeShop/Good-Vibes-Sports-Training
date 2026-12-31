/**
 * Local notifications for scheduled fitness tests (iPhone app only): 8:00 the day before and the day of.
 * Re-scheduled whenever the program changes; ids 2000-2019 are reserved for these.
 */
import { LocalNotifications } from '@capacitor/local-notifications';
import type { TestReminder } from './engine/coach/due';
import { isNative } from './native';

import { TEST_KIND_LABEL } from './engine/coach/fitnessTestLabels';
import { TEST_REMINDER_RANGE } from './notificationIds';
const FIRST_ID = TEST_REMINDER_RANGE.first;
const MAX = TEST_REMINDER_RANGE.count;

export function reminderText(r: TestReminder): { title: string; body: string } {
  const label = TEST_KIND_LABEL[r.kind];
  return r.when === 'eve'
    ? { title: 'Physical Fitness Test tomorrow', body: `${label} is scheduled for tomorrow: push-ups, sit-ups and a 2-mile run.` }
    : { title: 'Physical Fitness Test today', body: `${label} is scheduled for today: push-ups, sit-ups and a 2-mile run.` };
}

export async function scheduleTestReminders(reminders: TestReminder[]): Promise<void> {
  if (!isNative()) return;
  try {
    await LocalNotifications.cancel({ notifications: Array.from({ length: MAX }, (_, i) => ({ id: FIRST_ID + i })) });
    if (!reminders.length) return;
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') {
      const asked = await LocalNotifications.requestPermissions();
      if (asked.display !== 'granted') return;
    }
    await LocalNotifications.schedule({
      notifications: reminders.slice(0, MAX).map((r, i) => {
        const [y, m, d] = r.date.split('-').map(Number);
        return { id: FIRST_ID + i, ...reminderText(r), schedule: { at: new Date(y, m - 1, d, r.hour, 0, 0) } };
      }),
    });
  } catch {
    // Reminders are a convenience; the Today banner still shows a due test.
  }
}
