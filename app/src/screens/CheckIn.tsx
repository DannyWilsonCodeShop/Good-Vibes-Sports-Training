import { BRAND_NAME } from '../brand';
import { useEffect, useRef, useState } from 'react';
import { PhotoSlot, PHOTO_GUIDANCE } from '../components/PhotoSlot';
import { flushPhotoQueue, queuePhoto } from '../aws/photos';
import { markCheckInDone } from '../engine/coach/adapt';
import type { CheckInRecord, PhotoRecord } from '../engine/coach/types';
import { validBodyWeight } from '../engine/body';
import { ANGLES, type Angle } from '../engine/photoTimeline';
import { photoKey, resizeToJpeg } from '../engine/photos';
import { convert } from '../engine/session';
import { fmtShort, todayLocal } from '../format';
import { newId, type AppData } from '../store';

export type CheckInKind = CheckInRecord['kind'];

const TITLE: Record<CheckInKind, string> = { start: 'Starting check-in', weekly: 'Weekly check-in', end: 'Final check-in' };
const NOTICE = `${BRAND_NAME} is a tracking tool and doesn't give medical advice. Weight and photos stay private and are never sent to the AI.`;

interface Picked {
  blob: Blob;
  w: number;
  h: number;
  url: string;
}

/** Weekly weigh-in and three optional photos (Requirement 8). Skip leaves everything as it was. */
export function CheckIn({
  data,
  weekStart,
  kind,
  onDone,
  onExit,
}: {
  data: AppData;
  weekStart: string;
  kind: CheckInKind;
  onDone: () => void;
  onExit: () => void;
}) {
  const unit = data.settings.unit;
  const today = todayLocal();
  const latest = [...data.bodyWeights].sort((a, b) => b.date.localeCompare(a.date))[0];
  const [text, setText] = useState(() => (latest ? String(Math.round(convert(latest.weight, latest.unit, unit) * 10) / 10) : ''));
  const [picked, setPicked] = useState<Partial<Record<Angle, Picked>>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const urls = useRef<string[]>([]);
  useEffect(
    () => () => {
      urls.current.forEach((u) => URL.revokeObjectURL(u));
    },
    [],
  );

  const weight = parseFloat(text);
  const hasWeight = text.trim() !== '';
  const weightOk = !hasWeight || validBodyWeight(weight, unit, today, today);
  const count = Object.keys(picked).length;
  const canSave = !saving && weightOk && (hasWeight || count > 0);

  async function onPicked(angle: Angle, file: Blob) {
    setMsg(null);
    try {
      const { blob, w, h } = await resizeToJpeg(file, 1280, 0.8);
      const url = URL.createObjectURL(blob);
      urls.current.push(url);
      setPicked((p) => ({ ...p, [angle]: { blob, w, h, url } }));
    } catch {
      setMsg('That file could not be used as a photo. Try another one.');
    }
  }

  async function save() {
    if (!canSave) return;
    setSaving(true);
    setMsg(null);
    try {
      const existing = data.checkIns.find((c) => c.weekStart === weekStart);
      let bodyWeightId = existing?.bodyWeightId;
      if (hasWeight) {
        bodyWeightId = newId();
        data.saveBodyWeight({ id: bodyWeightId, date: today, weight: Math.round(weight * 10) / 10, unit });
      }
      const photoIds = [...(existing?.photoIds ?? [])];
      for (const angle of ANGLES) {
        const p = picked[angle];
        if (!p) continue;
        const id = newId();
        await queuePhoto(id, p.blob);
        const rec: PhotoRecord = { id, date: today, angle, kind, key: photoKey(data.user.sub, id), bytes: p.blob.size, w: p.w, h: p.h, weekStart };
        data.savePhoto(rec);
        photoIds.push(id);
      }
      void flushPhotoQueue();
      const rec: CheckInRecord = { weekStart, kind, ...(bodyWeightId ? { bodyWeightId } : {}), photoIds, doneAt: new Date().toISOString() };
      data.saveCheckIn(rec);
      const week = data.programWeeks.find((w) => w.weekStart === weekStart);
      if (week) {
        const next = markCheckInDone(week, rec);
        if (next !== week) data.saveProgramWeeks([next]);
      }
      onDone();
    } catch {
      setSaving(false);
      setMsg('Could not save on this device. Try again.');
    }
  }

  return (
    <div className="ci">
      <h1>{TITLE[kind]}</h1>
      <p className="muted tiny" style={{ margin: 0 }}>{NOTICE}</p>

      <div className="ci-weigh">
        <label htmlFor="ci-weight" className="small" style={{ fontWeight: 600 }}>Weight ({unit})</label>
        <input id="ci-weight" type="number" inputMode="decimal" step="0.1" min="0" value={text} onChange={(e) => setText(e.target.value)} placeholder={unit} />
        <span className="muted tiny" style={{ marginLeft: 'auto' }}>{fmtShort(today)}</span>
      </div>
      {!weightOk && <p className="error" style={{ margin: 0 }}>Enter a weight in {unit}, or leave it empty.</p>}

      <div className="caps">{kind === 'start' ? 'Starting photos (optional)' : 'Photos (optional)'}</div>
      {kind === 'start' && <p className="muted tiny" style={{ margin: 0 }}>Take your starting photos now: front, side and back. Later check-ins compare with these.</p>}
      <div className="ci-photos">
        {ANGLES.map((a) => (
          <PhotoSlot
            key={a}
            angle={a}
            url={picked[a]?.url ?? null}
            onMessage={setMsg}
            onPicked={(f) => onPicked(a, f)}
            onRemove={() => setPicked((p) => ({ ...p, [a]: undefined }))}
          />
        ))}
      </div>
      <p className="muted tiny" style={{ margin: 0 }}>{PHOTO_GUIDANCE} Same spot and light each time. You can retake before saving.</p>
      {msg && <p className="error" role="alert" style={{ margin: 0 }}>{msg}</p>}

      <div className="ci-foot">
        <button className="primary" disabled={!canSave} onClick={save}>
          {saving ? 'Saving…' : 'Save check-in'}
        </button>
        <button className="link muted" onClick={onExit} disabled={saving}>
          Skip
        </button>
      </div>
    </div>
  );
}
