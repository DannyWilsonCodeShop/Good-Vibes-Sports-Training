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

export const isNative = () => Capacitor.isNativePlatform();

const REST_NOTIFICATION_ID = 1001;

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
