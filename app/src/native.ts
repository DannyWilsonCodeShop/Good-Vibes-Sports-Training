/**
 * Native iPhone touches when running inside the App Store app (Capacitor). On the web these are no-ops.
 * - Haptic tap when a set is logged.
 * - Screen stays awake during a workout.
 * - A local notification when the program's 2:00 between-set window ends (works with the phone locked).
 */
import { KeepAwake } from '@capacitor-community/keep-awake';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { LocalNotifications } from '@capacitor/local-notifications';
import { idsOf, INTERVAL_RANGE, OLD_INTERVAL_RANGE, REST_ID } from './notificationIds';

export const isNative = () => Capacitor.isNativePlatform();

const REST_NOTIFICATION_ID = REST_ID;

export async function tapHaptic(): Promise<void> {
  if (!isNative()) return;
  await Haptics.impact({ style: ImpactStyle.Medium }).catch(() => {});
}

export async function setKeepAwake(on: boolean): Promise<void> {
  if (!isNative()) return;
  await (on ? KeepAwake.keepAwake() : KeepAwake.allowSleep()).catch(() => {});
}

/** Schedule (or replace) the end-of-break reminder `seconds` from now (fires with the phone locked). */
export async function scheduleRestReminder(seconds: number, nextName: string): Promise<void> {
  if (!isNative()) return;
  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') {
      const asked = await LocalNotifications.requestPermissions();
      if (asked.display !== 'granted') return;
    }
    await LocalNotifications.cancel({ notifications: [{ id: REST_NOTIFICATION_ID }] });
    await LocalNotifications.schedule({
      notifications: [
        {
          id: REST_NOTIFICATION_ID,
          title: "Break's over",
          body: `Next: ${nextName}`,
          schedule: { at: new Date(Date.now() + seconds * 1000) },
        },
      ],
    });
  } catch {
    // Notifications are a convenience; ignore failures.
  }
}

export async function cancelRestReminder(): Promise<void> {
  if (!isNative()) return;
  await LocalNotifications.cancel({ notifications: [{ id: REST_NOTIFICATION_ID }] }).catch(() => {});
}

const INTERVAL_ID_BASE = INTERVAL_RANGE.first;
const INTERVAL_MAX = INTERVAL_RANGE.count;
const OLD_INTERVAL_FLAG = 'vybe.oldIntervalIdsCleared';

/** Replace the pending part-start alerts of an interval run (they fire with the phone locked). */
export async function scheduleIntervalAlerts(alerts: { inMs: number; title: string; body: string }[]): Promise<void> {
  if (!isNative()) return;
  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') {
      const asked = await LocalNotifications.requestPermissions();
      if (asked.display !== 'granted') return;
    }
    await cancelIntervalAlerts();
    const now = Date.now();
    const list = alerts.slice(0, INTERVAL_MAX);
    if (!list.length) return;
    await LocalNotifications.schedule({
      notifications: list.map((a, i) => ({ id: INTERVAL_ID_BASE + i, title: a.title, body: a.body, schedule: { at: new Date(now + Math.max(1000, a.inMs)) } })),
    });
  } catch {
    // Notifications are a convenience; ignore failures.
  }
}

export async function cancelIntervalAlerts(): Promise<void> {
  if (!isNative()) return;
  const ids = idsOf(INTERVAL_RANGE).map((id) => ({ id }));
  // Older builds scheduled interval alerts at 2000-2039, which overlaps the test reminder range. Cancel that once
  // (not on every call, or it would wipe the test reminders); test reminders are re-scheduled on program changes.
  try {
    if (localStorage.getItem(OLD_INTERVAL_FLAG) !== '1') {
      ids.push(...idsOf(OLD_INTERVAL_RANGE).map((id) => ({ id })));
      localStorage.setItem(OLD_INTERVAL_FLAG, '1');
    }
  } catch {
    // Storage unavailable: skip the one-time cleanup.
  }
  await LocalNotifications.cancel({ notifications: ids }).catch(() => {});
}
