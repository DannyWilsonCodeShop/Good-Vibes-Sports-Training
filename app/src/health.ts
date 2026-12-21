/**
 * Apple Health (iPhone app only): saves a finished workout's type, start and end time.
 * Nothing is read from Health. Native side: VybeHealthPlugin in ios/App/App/CapacitorView.swift.
 */
import { registerPlugin } from '@capacitor/core';
import type { Session } from './engine/types';
import { isNative } from './native';

interface VybeHealthPlugin {
  isAvailable(): Promise<{ available: boolean }>;
  requestAuthorization(): Promise<{ granted: boolean }>;
  saveWorkout(o: { id: string; type: string; start: number; end: number }): Promise<{ uuid: string }>;
}

const VybeHealth = registerPlugin<VybeHealthPlugin>('VybeHealth');

export async function healthAvailable(): Promise<boolean> {
  if (!isNative()) return false;
  try {
    return (await VybeHealth.isAvailable()).available;
  } catch {
    return false;
  }
}

/** Ask for permission to save workouts. Returns true when saving is allowed. */
export async function requestHealth(): Promise<boolean> {
  try {
    return (await VybeHealth.requestAuthorization()).granted;
  } catch {
    return false;
  }
}

export async function saveToHealth(s: Session): Promise<boolean> {
  if (!isNative() || !s.finishedAt) return false;
  const start = Date.parse(s.startedAt);
  const end = Date.parse(s.finishedAt);
  if (!(end > start)) return false;
  try {
    await VybeHealth.saveWorkout({ id: s.id, type: s.type, start, end });
    return true;
  } catch {
    return false;
  }
}
