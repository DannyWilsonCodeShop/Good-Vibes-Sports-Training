/** Coach voices: list the device's English voices, best quality first. */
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

let nativeCache: Voice[] | null = null;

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

export const VOICE_SAMPLE = "Hi, I'm your VYBE coach. Let's get to work.";
