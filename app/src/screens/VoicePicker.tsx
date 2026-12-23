import { useEffect, useState } from 'react';
import { speak, unlockAudio } from '../coach/audio';
import { allowedVoices, baseName, listVoices, resolveVoice, VOICE_SAMPLE, type Voice } from '../coach/voices';

const tag = (v: Voice) => (/premium/i.test(v.voiceURI + v.name) ? ' · Premium' : /enhanced/i.test(v.voiceURI + v.name) ? ' · Enhanced' : '');

/** Pick the coach voice from the allow-list. `value` is a saved voiceURI; unset or disallowed shows Tessa. */
export function VoicePicker({ value, onChange }: { value?: string; onChange: (uri?: string) => void }) {
  const [voices, setVoices] = useState<Voice[]>([]);
  useEffect(() => {
    let alive = true;
    const load = () =>
      listVoices()
        .then((v) => alive && setVoices(v))
        .catch(() => {});
    load();
    const synth = typeof speechSynthesis !== 'undefined' ? speechSynthesis : undefined;
    synth?.addEventListener?.('voiceschanged', load);
    return () => {
      alive = false;
      synth?.removeEventListener?.('voiceschanged', load);
    };
  }, []);
  const allowed = allowedVoices(voices);
  const resolved = resolveVoice(value, voices);
  return (
    <div className="card voice-picker">
      <label className="field">
        Coach voice
        <select value={resolved ?? ''} onChange={(e) => onChange(e.target.value || undefined)}>
          {allowed.length === 0 && <option value="">Device default</option>}
          {allowed.map((v) => (
            <option key={v.voiceURI} value={v.voiceURI}>
              {baseName(v)}
              {tag(v)}
            </option>
          ))}
        </select>
      </label>
      {allowed.length === 0 && (
        <p className="muted tiny">The recommended coach voices aren't installed on this device, so the device default voice is used.</p>
      )}
      <button
        className="secondary"
        style={{ marginTop: 10 }}
        onClick={() => {
          unlockAudio();
          speak(VOICE_SAMPLE, { voice: resolved });
        }}
      >
        Play sample
      </button>
      <p className="muted tiny" style={{ marginBottom: 0 }}>
        For a more natural voice on iPhone: open Settings → Accessibility → Spoken Content → Voices → English, download an Enhanced or Premium voice, then come back and pick it here.
      </p>
    </div>
  );
}
