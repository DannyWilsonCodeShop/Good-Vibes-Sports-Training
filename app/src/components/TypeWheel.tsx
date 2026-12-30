import { useEffect, useRef, useState } from 'react';
import type { TrainingType } from '../engine/types';
import { createDailyOnce } from '../engine/coach/today';
import { wheelSlot, wheelStep, type WheelSlot } from '../engine/wheel';
import { TRAINING_ICON } from './Icons';

export interface WheelItem {
  type: TrainingType;
  name: string;
  status: string;
}

// The wheel keeps its position while the app stays open and starts on the first item at launch.
let savedIndex = 0;
const wheelOnce = createDailyOnce();

/** Put the wheel on `index` the first time it is called on a calendar day; later calls (and manual turning) win. */
export function startWheelOnce(index: number, today: string): void {
  if (wheelOnce(today)) savedIndex = index;
}

const BASE = 270; // centre card width (px) the slot math is written for
// Where the athlete sits in each 16:9 photo, so object-fit: cover keeps them in frame.
const PHOTO: Record<TrainingType, { src: string; pos: string }> = {
  strength: { src: '/categories/strength-training.webp', pos: '66% 40%' },
  jump: { src: '/categories/plyometrics.webp', pos: '72% 40%' },
  calisthenics: { src: '/categories/calisthenics.webp', pos: '75% 40%' },
  yoga: { src: '/categories/yoga.webp', pos: '66% 40%' },
  hoops: { src: '/categories/basketball.webp', pos: '68% 40%' },
  run: { src: '/categories/outdoor-run.webp', pos: '72% 40%' },
};
const DRAG_PX = 6;
const ANIM_MS = 250;

function reduced(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function lerpSlot(a: WheelSlot, b: WheelSlot, f: number): WheelSlot {
  return {
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    scale: a.scale + (b.scale - a.scale) * f,
    opacity: a.opacity + (b.opacity - a.opacity) * f,
    hidden: a.hidden && b.hidden,
  };
}

/** Signed distance of item i from float position `pos`, in [-n/2, n/2). */
function floatOffset(i: number, pos: number, n: number): number {
  let d = (((i - pos) % n) + n) % n;
  if (d >= n / 2) d -= n;
  return d;
}

interface Drag {
  x0: number;
  pos0: number;
  moved: boolean;
  samples: { t: number; x: number }[];
}

export function TypeWheel({ items, onOpen }: { items: WheelItem[]; onOpen: (type: TrainingType) => void }) {
  const n = items.length;
  const [pos, setPos] = useState(savedIndex % n);
  const posRef = useRef(pos);
  const targetRef = useRef(pos);
  const raf = useRef(0);
  const drag = useRef<Drag | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState<Set<TrainingType>>(new Set());

  const show = (p: number) => {
    posRef.current = p;
    setPos(p);
  };
  const stopAnim = () => {
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = 0;
  };
  useEffect(
    () => () => {
      stopAnim();
      savedIndex = wheelStep(Math.round(targetRef.current), 0, n);
    },
    [n],
  );

  const step = () => {
    const c = stage.current?.querySelector<HTMLElement>('.wheel-card')?.offsetWidth ?? BASE;
    return (wheelSlot(1).x / BASE) * c;
  };

  const animateTo = (target: number) => {
    stopAnim();
    targetRef.current = target;
    savedIndex = wheelStep(Math.round(target), 0, n);
    const from = posRef.current;
    const finish = () => {
      raf.current = 0;
      // Normalise so the numbers stay small; the picture is identical.
      const idx = wheelStep(Math.round(target), 0, n);
      targetRef.current = idx;
      show(idx);
    };
    if (reduced() || from === target) {
      finish();
      return;
    }
    const t0 = performance.now();
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0) / ANIM_MS);
      const e = 1 - (1 - k) * (1 - k) * (1 - k);
      if (k >= 1) return finish();
      show(from + (target - from) * e);
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  };

  const turn = (delta: number) => animateTo(Math.round(targetRef.current) + delta);

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    stopAnim();
    targetRef.current = posRef.current;
    drag.current = { x0: e.clientX, pos0: posRef.current, moved: false, samples: [{ t: e.timeStamp, x: e.clientX }] };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* not capturable (synthetic event) */
    }
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x0;
    if (!d.moved && Math.abs(dx) < DRAG_PX) return;
    d.moved = true;
    d.samples.push({ t: e.timeStamp, x: e.clientX });
    if (d.samples.length > 8) d.samples.shift();
    show(d.pos0 - dx / step());
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (!d.moved) {
      const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-i]');
      if (!el) return;
      const i = Number(el.dataset.i);
      const off = Math.round(floatOffset(i, posRef.current, n));
      if (off === 0) onOpen(items[i].type);
      else animateTo(Math.round(posRef.current) + off);
      return;
    }
    const recent = d.samples.filter((s) => e.timeStamp - s.t <= 120);
    const a = recent[0];
    const b = recent[recent.length - 1];
    const v = a && b && b.t > a.t ? (b.x - a.x) / (b.t - a.t) : 0; // px per ms
    const glide = Math.max(-2, Math.min(2, (-v * 140) / step()));
    animateTo(Math.round(posRef.current + glide));
  };
  const onPointerCancel = () => {
    if (!drag.current) return;
    drag.current = null;
    animateTo(Math.round(posRef.current));
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      turn(-1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      turn(1);
    }
  };

  const idx = wheelStep(Math.round(pos), 0, n);
  const cur = items[idx];
  return (
    <div className="wheel">
      <div
        className="wheel-area"
        ref={stage}
        tabIndex={0}
        role="group"
        aria-label="Training types"
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
      >
        {items.map((it, i) => {
          const d = floatOffset(i, pos, n);
          const lo = Math.floor(d);
          const s = lerpSlot(wheelSlot(lo), wheelSlot(lo + 1), d - lo);
          const I = TRAINING_ICON[it.type];
          const ph = PHOTO[it.type];
          const bad = failed.has(it.type);
          const textOn = Math.max(0, 1 - Math.abs(d) * 2.2);
          return (
            <div
              key={it.type}
              className={`wheel-card${Math.abs(d) < 0.5 ? ' center' : ''}${bad ? ' nophoto' : ''}`}
              data-i={i}
              data-type={it.type}
              aria-hidden="true"
              style={{
                transform: `translate(${(s.x / BASE) * 100}%, ${(s.y / BASE) * 100}%) scale(${s.scale})`,
                opacity: s.opacity,
                zIndex: 100 - Math.round(Math.abs(d) * 10),
                pointerEvents: s.opacity < 0.2 ? 'none' : 'auto',
              }}
            >
              {bad ? (
                <span className="wheel-fallback">
                  <I size={96} strokeWidth={1.3} />
                </span>
              ) : (
                <img
                  className="wheel-photo"
                  src={ph.src}
                  alt=""
                  decoding="async"
                  draggable={false}
                  style={{ objectPosition: ph.pos }}
                  onError={() => setFailed((f) => new Set(f).add(it.type))}
                />
              )}
              <span className="wheel-badge">
                <I size={18} strokeWidth={1.8} />
              </span>
              <span className="wheel-shade" style={{ opacity: textOn }}>
                <span className="wheel-name">{it.name}</span>
                <span className="wheel-status">{it.status}</span>
              </span>
            </div>
          );
        })}
      </div>
      <button className="wheel-sr" aria-label="Previous type" onClick={() => turn(-1)} />
      <button className="wheel-sr" aria-label="Next type" onClick={() => turn(1)} />
      <div className="wheel-sr" aria-live="polite">
        {cur.name}. {cur.status}
      </div>
      <button className="primary wheel-open" onClick={() => onOpen(cur.type)} aria-label={`Open ${cur.name}`}>
        Open
      </button>
      <div className="wheel-dots" aria-hidden="true">
        {items.map((it, i) => (
          <span key={it.type} className={i === idx ? 'on' : ''} />
        ))}
      </div>
    </div>
  );
}
