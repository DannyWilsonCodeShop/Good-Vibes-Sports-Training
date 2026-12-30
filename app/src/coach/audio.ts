/**
 * Beeps (Web Audio) and voice (native text-to-speech on iPhone, Web Speech in the browser).
 * On iPhone the audio session (AppDelegate.swift) mixes with other apps and plays on silent. It is only
 * activated with "duck others" while the coach speaks, so Spotify / Apple Music stay at full volume otherwise.
 */
import { QueueStrategy, TextToSpeech } from '@capacitor-community/text-to-speech';
import { registerPlugin } from '@capacitor/core';
import { isNative } from '../native';
import { nativeVoiceIndex, resolveSavedVoice, webVoice } from './voices';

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
    // Don't leave the audio engine running between beeps: an idle running context keeps the phone's
    // audio session busy, which can keep Spotify quieter.
    const c = ctx;
    if (suspendTimer) clearTimeout(suspendTimer);
    suspendTimer = setTimeout(() => c.suspend().catch(() => {}), (t - c.currentTime) * 1000 + 300);
  } catch {
    // ignore
  }
}
let suspendTimer: ReturnType<typeof setTimeout> | null = null;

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

// ---- voice choice
let voiceURI: string | undefined;
/** Use this voice for all call-outs (undefined = device default English voice). */
export function setVoice(uri: string | undefined): void {
  voiceURI = uri;
}

// ---- iPhone: lower other apps' audio only while the coach speaks (VybeAudio in CapacitorView.swift)
interface VybeAudioPlugin {
  duck(): Promise<void>;
  unduck(): Promise<void>;
}
const VybeAudio = registerPlugin<VybeAudioPlugin>('VybeAudio');
let speaking = 0; // latest utterance number
let unduckTimer: ReturnType<typeof setTimeout> | null = null;

function endDuck(n: number) {
  // Only the latest utterance restores the volume, after a short grace so back-to-back lines don't pump.
  if (n !== speaking) return;
  if (unduckTimer) clearTimeout(unduckTimer);
  unduckTimer = setTimeout(() => {
    if (n === speaking) VybeAudio.unduck().catch(() => {});
  }, 400);
}

/**
 * The one way the App speaks. One resolved voice for every line: the voice saved in Settings, else the default
 * coach voice (Tessa, as the picker shows), else the device default. A new line stops the one before it, and a
 * line that is still waiting for the voice or the audio session when a newer line (or stopSpeaking) arrives is
 * dropped, so lines never overlap or play out of order.
 */
export async function speak(text: string, opts: { voice?: string } = {}): Promise<void> {
  const t = forSpeech(text);
  if (!t) return;
  const n = ++speaking;
  const uri = await resolveSavedVoice(opts.voice || voiceURI).catch(() => undefined);
  if (n !== speaking) return;
  if (isNative()) {
    if (unduckTimer) clearTimeout(unduckTimer);
    try {
      await VybeAudio.duck().catch(() => {});
      const voice = await nativeVoiceIndex(uri).catch(() => -1);
      if (n !== speaking) return;
      await TextToSpeech.speak({ text: t, lang: 'en-US', rate: 1.0, voice, queueStrategy: QueueStrategy.Flush });
    } catch {
      // speech is optional
    } finally {
      endDuck(n);
    }
    return;
  }
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(t);
  u.lang = 'en-US';
  u.rate = 1.0;
  const v = webVoice(uri);
  if (v) u.voice = v;
  speechSynthesis.speak(u);
}

export function stopSpeaking(): void {
  speaking++; // drop any line still waiting to start
  if (isNative()) {
    TextToSpeech.stop().catch(() => {});
    endDuck(speaking);
  } else if ('speechSynthesis' in window) speechSynthesis.cancel();
}
