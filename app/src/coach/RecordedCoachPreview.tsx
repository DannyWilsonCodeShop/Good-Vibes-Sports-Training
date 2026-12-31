import { useEffect, useRef, useState } from 'react';
import { playCue, stopRecordedCoach } from './recordedAudio';
import type { CueId } from './voiceManifest';

export const RECORDED_COACH_PREVIEW_CUE = { id: 'coach-sample', label: 'Coach sample' } as const satisfies { id: CueId; label: string };

export function RecordedCoachPreview() {
  const [status, setStatus] = useState('Ready');
  const request = useRef(0);

  useEffect(
    () => () => {
      request.current++;
      stopRecordedCoach();
    },
    [],
  );

  async function play() {
    const token = ++request.current;
    setStatus('Playing sample…');
    const result = await playCue(RECORDED_COACH_PREVIEW_CUE.id);
    if (token !== request.current) return;
    if (result.status === 'ended') setStatus('Sample finished');
    else if (result.status === 'stopped' || result.status === 'superseded') setStatus('Stopped');
    else setStatus('Could not play sample');
  }

  function stop() {
    request.current++;
    stopRecordedCoach();
    setStatus('Stopped');
  }

  return (
    <div className="card recorded-coach-preview">
      <div className="row recorded-coach-preview-head">
        <strong>Recorded coach</strong>
        <span className="badge accent">Ready · 7 batches</span>
      </div>
      <p className="muted small">312 installed cues. Audio loads only when you request it.</p>
      <div className="recorded-coach-preview-grid">
        <button className="secondary" onClick={play}>Play sample</button>
        <button className="text-btn danger" onClick={stop}>Stop</button>
      </div>
      <div className="muted tiny recorded-coach-preview-status" role="status" aria-live="polite">{status}</div>
    </div>
  );
}
