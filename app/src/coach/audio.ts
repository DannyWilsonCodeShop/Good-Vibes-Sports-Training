/** Web Audio beeps and the native bridge used to duck music during recorded coach clips. */
import { registerPlugin } from '@capacitor/core';
import { isNative } from '../native';

let ctx: AudioContext | null = null;
let suspendTimer: ReturnType<typeof setTimeout> | null = null;

/** Call from a tap. Browsers only allow audio after a user gesture. */
export function unlockAudio(): void {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx ??= new AC();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  } catch {
    // Audio is optional.
  }
}

export type BeepKind = 'tick' | 'go' | 'done';

const BEEPS: Record<BeepKind, { f: number; ms: number }[]> = {
  tick: [{ f: 880, ms: 140 }],
  go: [{ f: 1320, ms: 420 }],
  done: [
    { f: 990, ms: 160 },
    { f: 1480, ms: 320 },
  ],
};

export function beep(kind: BeepKind): void {
  if (!ctx) return;
  try {
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    let t = ctx.currentTime + 0.01;
    for (const { f, ms } of BEEPS[kind]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.5, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + ms / 1000 + 0.02);
      t += ms / 1000 + 0.06;
    }
    // Do not leave the audio engine running between beeps; that can keep music quieter.
    const context = ctx;
    if (suspendTimer) clearTimeout(suspendTimer);
    suspendTimer = setTimeout(() => context.suspend().catch(() => {}), (t - context.currentTime) * 1000 + 300);
  } catch {
    // Beeps are optional.
  }
}

// VybeAudio is an internal Capacitor bridge. The user-facing brand and bundle id are unchanged here.
interface VybeAudioPlugin {
  duck(): Promise<void>;
  unduck(): Promise<void>;
}
const VybeAudio = registerPlugin<VybeAudioPlugin>('VybeAudio');

export type AudioDuckToken = number | null;
let duckGeneration = 0;
let unduckTimer: ReturnType<typeof setTimeout> | null = null;

/** Start one native ducking interval. Web playback receives a no-op null token. */
export async function duckAudio(): Promise<AudioDuckToken> {
  if (!isNative()) return null;
  if (unduckTimer) {
    clearTimeout(unduckTimer);
    unduckTimer = null;
  }
  const token = ++duckGeneration;
  await VybeAudio.duck().catch(() => {});
  return token;
}

/** End only the matching interval; stale clips can never unduck newer coach audio. */
export function unduckAudio(token: AudioDuckToken, delayMs = 0): void {
  if (token === null || token !== duckGeneration) return;
  if (unduckTimer) return;
  const finish = () => {
    unduckTimer = null;
    if (token !== duckGeneration) return;
    duckGeneration++;
    VybeAudio.unduck().catch(() => {});
  };
  if (delayMs > 0) unduckTimer = setTimeout(finish, delayMs);
  else finish();
}
