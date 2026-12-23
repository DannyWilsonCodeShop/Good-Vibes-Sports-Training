import { useEffect, useState } from 'react';
import { speak, unlockAudio } from '../coach/audio';
import { listVoices, VOICE_SAMPLE, type Voice } from '../coach/voices';

const tag = (v: Voice) => (/premium/i.test(v.voiceURI + v.name) ? ' · Premium' : /enhanced/i.test(v.voiceURI + v.name) ? ' · Enhanced' : '');

/** Pick the coach voice. `value` is a voiceURI; undefined means the device default. */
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
  const known = !value || voices.some((v) => v.voiceURI === value);
  return (
    <div className="card voice-picker">
      <label className="field">
        Coach voice
        <select value={value ?? ''} onChange={(e) => onChange(e.target.value || undefined)}>
          <option value="">Device default</option>
          {!known && <option value={value}>Saved voice</option>}
          {voices.map((v) => (
            <option key={v.voiceURI} value={v.voiceURI}>
              {v.name} ({v.lang}){tag(v)}
            </option>
          ))}
        </select>
      </label>
      <button
        className="secondary"
        style={{ marginTop: 10 }}
        onClick={() => {
          unlockAudio();
          speak(VOICE_SAMPLE, { voice: value ?? '' });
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
