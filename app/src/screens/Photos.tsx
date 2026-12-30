import { BRAND_NAME } from '../brand';
import { useState } from 'react';
import { PhotoCompare, PhotoTile, usePhotoUrl } from '../components/PhotoCompare';
import { deleteRemotePhoto, pendingPhotos, removePending } from '../aws/photos';
import type { PhotoRecord } from '../engine/coach/types';
import { ANGLE_LABEL, KIND_LABEL, checkInOfPhoto, groupByWeek, removePhotoFromCheckIn } from '../engine/photoTimeline';
import { fmtDate, fmtShort } from '../format';
import type { AppData } from '../store';

/** Shares the photo file with the system share sheet, or saves it to the device when sharing is not available. */
async function shareOrDownload(url: string, name: string): Promise<'shared' | 'saved' | 'cancelled'> {
  const blob = await (await fetch(url)).blob();
  const file = new File([blob], name, { type: blob.type || 'image/jpeg' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: `${BRAND_NAME} progress photo` });
      return 'shared';
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return 'cancelled';
      // Fall through to a download.
    }
  }
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
  return 'saved';
}

function Viewer({ data, photo, onClose }: { data: AppData; photo: PhotoRecord; onClose: () => void }) {
  const { url, failed } = usePhotoUrl(photo.key);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const name = `starting-line-${photo.angle}-${photo.date}.jpg`;

  async function share() {
    if (!url) return;
    setMsg(null);
    try {
      const r = await shareOrDownload(url, name);
      if (r === 'saved') setMsg('Saved to your downloads.');
    } catch {
      setMsg('Could not share this photo.');
    }
  }

  async function remove() {
    setBusy(true);
    setMsg(null);
    const wasPending = (await pendingPhotos().catch(() => [])).some((p) => p.id === photo.id);
    try {
      await deleteRemotePhoto(photo.key);
    } catch {
      // A photo that never uploaded has nothing stored; otherwise keep it so the stored file is not orphaned.
      if (!wasPending) {
        setBusy(false);
        setConfirm(false);
        setMsg('Could not delete right now. Check your connection and try again.');
        return;
      }
    }
    await removePending(photo.id).catch(() => {});
    const c = checkInOfPhoto(data.checkIns, photo.id);
    if (c) data.saveCheckIn(removePhotoFromCheckIn(c, photo.id));
    data.deletePhoto(photo);
    onClose();
  }

  return (
    <div className="pp-full" role="dialog" aria-label="Photo">
      <div className="row">
        <div>
          <div style={{ fontWeight: 700 }}>{ANGLE_LABEL[photo.angle]} · {KIND_LABEL[photo.kind]}</div>
          <div className="muted small">{fmtDate(photo.date)}</div>
        </div>
        <button className="link" onClick={onClose} disabled={busy}>Close</button>
      </div>
      <div className="pp-full-img" style={url ? { backgroundImage: `url("${url}")` } : undefined} role="img" aria-label={`${ANGLE_LABEL[photo.angle]} photo, ${fmtShort(photo.date)}`}>
        {failed && <p className="muted small" style={{ textAlign: 'center' }}>Could not load this photo.</p>}
      </div>
      {msg && <p className="small" role="status" style={{ margin: 0 }}>{msg}</p>}
      {confirm ? (
        <div className="pp-confirm">
          <div style={{ fontWeight: 600 }}>Delete this photo?</div>
          <div className="muted small">It is removed from this device and from your private storage. This cannot be undone.</div>
          <div className="pp-full-actions">
            <button className="secondary" onClick={() => setConfirm(false)} disabled={busy}>Keep</button>
            <button className="primary" onClick={remove} disabled={busy}>{busy ? 'Deleting…' : 'Delete'}</button>
          </div>
        </div>
      ) : (
        <div className="pp-full-actions">
          <button className="secondary" onClick={share} disabled={!url}>Share</button>
          <button className="secondary danger" onClick={() => setConfirm(true)}>Delete</button>
        </div>
      )}
    </div>
  );
}

/** Progress photos: a timeline by week and a side-by-side compare. Dates and labels only. */
export function Photos({ data, onBack }: { data: AppData; onBack: () => void }) {
  const [mode, setMode] = useState<'timeline' | 'compare'>('timeline');
  const [open, setOpen] = useState<PhotoRecord | null>(null);
  const groups = groupByWeek(data.photos);
  // Keep the viewer in sync if the record disappears (deleted elsewhere).
  const current = open && data.photos.some((p) => p.id === open.id) ? open : null;

  return (
    <>
      <button className="link back" onClick={onBack}>‹ Back</button>
      <h1>Progress photos</h1>
      <p className="muted small" style={{ marginTop: 0 }}>Private to you. Never sent to the AI.</p>
      {data.photos.length === 0 ? (
        <p className="muted">No photos yet. Add them in a weekly check-in.</p>
      ) : (
        <>
          <div className="pp-tabs" role="tablist">
            <button role="tab" aria-selected={mode === 'timeline'} className={mode === 'timeline' ? 'active' : ''} onClick={() => setMode('timeline')}>Timeline</button>
            <button role="tab" aria-selected={mode === 'compare'} className={mode === 'compare' ? 'active' : ''} onClick={() => setMode('compare')}>Compare</button>
          </div>
          {mode === 'timeline' ? (
            groups.map((g) => (
              <section key={g.weekStart} className="pp-week">
                <div className="pp-week-head">
                  <span>Week of {fmtShort(g.weekStart)}</span>
                  <span className="pp-badge">{KIND_LABEL[g.kind]}</span>
                </div>
                <div className="pp-grid">
                  {g.photos.map((p) => (
                    <PhotoTile key={p.id} photo={p} className="pp-thumb" showLabel onOpen={setOpen} />
                  ))}
                </div>
              </section>
            ))
          ) : (
            <PhotoCompare photos={data.photos} onOpen={setOpen} />
          )}
        </>
      )}
      {current && <Viewer data={data} photo={current} onClose={() => setOpen(null)} />}
    </>
  );
}
