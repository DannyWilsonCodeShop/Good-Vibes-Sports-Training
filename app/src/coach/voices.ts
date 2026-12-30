/** Coach voices: list the device's English voices, best quality first. */
import { BRAND_NAME } from '../brand';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import { isNative } from '../native';

export interface Voice {
  name: string;
  lang: string;
  voiceURI: string;
}

const quality = (v: Voice) => (/premium/i.test(v.voiceURI + v.name) ? 0 : /enhanced/i.test(v.voiceURI + v.name) ? 1 : 2);

/** English voices only, no duplicates by voiceURI, Premium then Enhanced then standard, then by name. */
export function englishVoices(voices: Voice[]): Voice[] {
  const seen = new Set<string>();
  return voices
    .filter((v) => /^en/i.test(v.lang))
    .filter((v) => (seen.has(v.voiceURI) ? false : (seen.add(v.voiceURI), true)))
    .sort((a, b) => quality(a) - quality(b) || a.name.localeCompare(b.name) || a.lang.localeCompare(b.lang));
}

/** The only voices offered to the user, in display order. */
export const ALLOWED_VOICES = ['Tessa', 'Daniel', 'Karen', 'Moira', 'Rishi', 'Samantha'] as const;
export const DEFAULT_VOICE = 'Tessa';

/**
 * Voice name without quality or region suffixes: "Samantha (Enhanced)" -> "Samantha",
 * "Daniel (English (United Kingdom))" -> "Daniel", "Karen - Premium" -> "Karen".
 */
export function baseName(v: Pick<Voice, 'name'> | string): string {
  const name = typeof v === 'string' ? v : v.name;
  return name
    .replace(/\s*\(.*$/, '')
    .replace(/\s*[-–—]\s*(enhanced|premium|compact).*$/i, '')
    .trim();
}

const allowedRank = (v: Voice) => (ALLOWED_VOICES as readonly string[]).findIndex((n) => n.toLowerCase() === baseName(v).toLowerCase());

/** English voices whose base name is allowed: one per name (best quality), in ALLOWED_VOICES order. */
export function allowedVoices(list: Voice[]): Voice[] {
  const best = new Map<number, Voice>();
  for (const v of englishVoices(list)) {
    const r = allowedRank(v);
    if (r >= 0 && !best.has(r)) best.set(r, v); // englishVoices is already best quality first
  }
  return [...best.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v);
}

/** Saved voice if allowed and present, else Tessa, else the first allowed voice, else undefined (device default). */
export function resolveVoice(savedURI: string | undefined, list: Voice[]): string | undefined {
  const allowed = allowedVoices(list);
  if (savedURI && allowed.some((v) => v.voiceURI === savedURI)) return savedURI;
  const tessa = allowed.find((v) => baseName(v).toLowerCase() === DEFAULT_VOICE.toLowerCase());
  return (tessa ?? allowed[0])?.voiceURI;
}

let nativeCache: Voice[] | null = null;
let allowedCache: Voice[] | null = null;

/** All device voices, in the order the native plugin indexes them (needed to pass `voice: index`). */
export async function allVoices(): Promise<Voice[]> {
  if (isNative()) {
    if (!nativeCache) {
      const r = await TextToSpeech.getSupportedVoices();
      nativeCache = r.voices.map((v) => ({ name: v.name, lang: v.lang, voiceURI: v.voiceURI }));
    }
    return nativeCache;
  }
  if (!('speechSynthesis' in window)) return [];
  const get = () => speechSynthesis.getVoices().map((v) => ({ name: v.name, lang: v.lang, voiceURI: v.voiceURI }));
  const now = get();
  if (now.length) return now;
  return new Promise((resolve) => {
    const done = () => resolve(get());
    speechSynthesis.addEventListener('voiceschanged', done, { once: true });
    setTimeout(done, 1500);
  });
}

export const listVoices = async () => englishVoices(await allVoices());

/** Resolve the saved voice against the device's voices (list loaded lazily and cached once non-empty). */
export async function resolveSavedVoice(savedURI: string | undefined): Promise<string | undefined> {
  if (!allowedCache?.length) allowedCache = await allVoices().catch(() => []);
  return resolveVoice(savedURI, allowedCache);
}

/** Native plugin index of a voice, or -1 for the default voice. */
export async function nativeVoiceIndex(voiceURI: string | undefined): Promise<number> {
  if (!voiceURI) return -1;
  const all = await allVoices();
  return all.findIndex((v) => v.voiceURI === voiceURI);
}

export function webVoice(voiceURI: string | undefined): SpeechSynthesisVoice | undefined {
  if (!voiceURI || !('speechSynthesis' in window)) return undefined;
  return speechSynthesis.getVoices().find((v) => v.voiceURI === voiceURI);
}

export const VOICE_SAMPLE = `Hi, I'm your ${BRAND_NAME} coach. Let's get to work.`;
