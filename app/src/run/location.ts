/**
 * GPS watcher. iPhone: @capacitor-community/background-geolocation keeps fixes coming with the screen
 * locked (UIBackgroundModes: location). Web: navigator.geolocation while the page is open.
 */
import { BRAND_NAME } from '../brand';
import type { BackgroundGeolocationPlugin } from '@capacitor-community/background-geolocation';
import { registerPlugin } from '@capacitor/core';
import type { Fix } from '../engine/run';
import { isNative } from '../native';

const BackgroundGeolocation = registerPlugin<BackgroundGeolocationPlugin>('BackgroundGeolocation');

export type GpsStatus = 'starting' | 'ok' | 'denied' | 'unavailable';

/** Start watching. Returns a stop function. */
export async function watchLocation(onFix: (f: Fix) => void, onStatus: (s: GpsStatus) => void): Promise<() => void> {
  onStatus('starting');
  if (isNative()) {
    const id = await BackgroundGeolocation.addWatcher(
      {
        backgroundMessage: 'Tracking your run.',
        backgroundTitle: BRAND_NAME,
        requestPermissions: true,
        stale: false,
        distanceFilter: 2,
      },
      (loc, err) => {
        if (err) {
          onStatus(err.code === 'NOT_AUTHORIZED' ? 'denied' : 'unavailable');
          return;
        }
        if (!loc) return;
        onStatus('ok');
        onFix({ lat: loc.latitude, lng: loc.longitude, acc: loc.accuracy, t: loc.time ?? Date.now() });
      },
    );
    return () => {
      BackgroundGeolocation.removeWatcher({ id }).catch(() => {});
    };
  }
  if (!('geolocation' in navigator)) {
    onStatus('unavailable');
    return () => {};
  }
  const id = navigator.geolocation.watchPosition(
    (p) => {
      onStatus('ok');
      onFix({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, t: p.timestamp });
    },
    (e) => onStatus(e.code === e.PERMISSION_DENIED ? 'denied' : 'unavailable'),
    { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
  );
  return () => navigator.geolocation.clearWatch(id);
}

export function openLocationSettings(): void {
  if (isNative()) BackgroundGeolocation.openSettings().catch(() => {});
}
