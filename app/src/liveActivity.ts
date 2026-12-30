/**
 * Workout timer on the iPhone Lock Screen and Dynamic Island (Live Activity, iOS 17+).
 * Native side: VybeTimerPlugin (App/CapacitorView.swift) + the VybeTimer widget extension.
 */
import { registerPlugin } from '@capacitor/core';
import { isNative } from './native';

interface VybeTimerPlugin {
  show(o: { workout: string; title: string; detail: string; mode: 'exercise' | 'rest' | 'paused'; start: number; end?: number }): Promise<{ shown: boolean }>;
  end(): Promise<void>;
}

const VybeTimer = registerPlugin<VybeTimerPlugin>('VybeTimer');

let last = '';

export function showTimer(o: Parameters<VybeTimerPlugin['show']>[0]): void {
  if (!isNative()) return;
  // Skip identical updates (the wizard re-renders every 250 ms).
  const key = JSON.stringify({ ...o, start: Math.round(o.start / 1000) });
  if (key === last) return;
  last = key;
  VybeTimer.show(o).catch(() => {});
}

export function endTimer(): void {
  if (!isNative()) return;
  last = '';
  VybeTimer.end().catch(() => {});
}
