/**
 * Local notifications for workout reminders (iPhone app only; the web App schedules nothing).
 * Ids 3000-3019 are reserved for these (see notificationIds.ts for all ranges).
 */
import { BRAND_NAME } from './brand';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { Reminder } from './engine/workoutReminders';
import { isNative } from './native';
import { openLocationSettings } from './run/location';

import { WORKOUT_REMINDER_RANGE } from './notificationIds';
const FIRST_ID = WORKOUT_REMINDER_RANGE.first;
const MAX = WORKOUT_REMINDER_RANGE.count;

export const PERMISSION_REASON = 'So I can remind you at the time you picked';
export const DENIED_TEXT = `Notifications are off for ${BRAND_NAME}`;
export const WEB_LINE = 'Reminders work in the iPhone app.';

export type ReminderPermission = 'granted' | 'denied' | 'prompt' | 'web';

export async function reminderPermission(): Promise<ReminderPermission> {
  if (!isNative()) return 'web';
  try {
    const p = await LocalNotifications.checkPermissions();
    return p.display === 'granted' ? 'granted' : p.display === 'denied' ? 'denied' : 'prompt';
  } catch {
    return 'prompt';
  }
}

/** Ask once, when the user turns reminders on. Returns the resulting state. */
export async function askReminderPermission(): Promise<ReminderPermission> {
  if (!isNative()) return 'web';
  try {
    const cur = await reminderPermission();
    if (cur === 'granted' || cur === 'denied') return cur;
    const r = await LocalNotifications.requestPermissions();
    return r.display === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

/** Opens the app's page in the iPhone Settings app (the installed location plugin's call opens the app's settings page). */
export const openPhoneSettings = openLocationSettings;

/** The local-notification payloads for a reminder list. */
export function reminderNotifications(list: Reminder[]) {
  return list.slice(0, MAX).map((r, i) => {
    const [y, m, d] = r.date.split('-').map(Number);
    return {
      id: FIRST_ID + i,
      title: r.title,
      body: r.body,
      schedule: { at: new Date(y, m - 1, d, r.hour, r.minute, 0) },
      extra: { open: 'today', date: r.date },
    };
  });
}

/** Cancel the whole range, then schedule the list. Does not ask for permission. */
export async function scheduleWorkoutReminders(list: Reminder[]): Promise<void> {
  if (!isNative()) return;
  try {
    await LocalNotifications.cancel({ notifications: Array.from({ length: MAX }, (_, i) => ({ id: FIRST_ID + i })) });
    if (!list.length) return;
    if ((await reminderPermission()) !== 'granted') return;
    await LocalNotifications.schedule({ notifications: reminderNotifications(list) });
  } catch {
    // Reminders are a convenience; the Today screen still shows the plan.
  }
}

/** Calls `onOpen(date)` when the user taps a workout reminder. Returns a function that stops listening. */
export function listenForReminderTap(onOpen: (date: string) => void): () => void {
  if (!isNative()) return () => {};
  const handle = LocalNotifications.addListener('localNotificationActionPerformed', (e) => {
    const x = e.notification?.extra as { open?: string; date?: string } | undefined;
    if (x?.open === 'today') onOpen(x.date ?? '');
  });
  return () => {
    handle.then((h) => h.remove()).catch(() => {});
  };
}
