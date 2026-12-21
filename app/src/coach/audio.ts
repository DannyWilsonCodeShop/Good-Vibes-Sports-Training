/**
 * Beeps (Web Audio) and voice (native text-to-speech on iPhone, Web Speech in the browser).
 * On iPhone the app's audio session is set in AppDelegate.swift (.playback + .mixWithOthers), so the
 * coach plays over Spotify / Apple Music without pausing it and works with the ringer on silent.
 * (The text-to-speech plugin's own `category` option is ignored by its iOS code.)
 */
import { QueueStrategy, TextToSpeech } from '@capacitor-community/text-to-speech';
import { isNative } from '../native';

let ctx: AudioContext | null = null;

/** Call from a tap (Start, Log set...). Browsers only allow audio after a user gesture. */
export function unlockAudio(): void {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx ??= new AC();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    if (!isNative() && 'speechSynthesis' in window && !speechSynthesis.speaking) {
      // iOS Safari needs one utterance inside a gesture before later ones are allowed.
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      speechSynthesis.speak(u);
    }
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
  } catch {
    // ignore
  }
}

/** Make written names sound right when spoken. */
export function forSpeech(text: string): string {
  return text
    .replace(/\s*·\s*/g, ', ')
    .replace(/\b(\d+):00\b/g, '$1 minutes')
    .replace(/\bL\/R\b/g, 'left and right')
    .replace(/\bDB\b/g, 'dumbbell')
    .replace(/\bEZ\b/g, 'E Z')
    .replace(/\b17s\b/g, 'seventeens')
    .replace(/(\d)v(\d)/g, '$1 on $2')
    .replace(/&/g, 'and')
    .replace(/\bR\b/g, 'right')
    .replace(/\bL\b/g, 'left')
    .replace(/\s+/g, ' ')
    .trim();
}

export function speak(text: string): void {
  const t = forSpeech(text);
  if (!t) return;
  if (isNative()) {
    TextToSpeech.speak({ text: t, lang: 'en-US', rate: 1.0, category: 'playback', queueStrategy: QueueStrategy.Flush }).catch(() => {});
    return;
  }
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(t);
  u.lang = 'en-US';
  u.rate = 1.0;
  speechSynthesis.speak(u);
}

export function stopSpeaking(): void {
  if (isNative()) TextToSpeech.stop().catch(() => {});
  else if ('speechSynthesis' in window) speechSynthesis.cancel();
}
