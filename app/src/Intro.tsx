/**
 * Launch transition. The iOS launch screen (LaunchScreen.storyboard) shows the Track_Mark 120pt wide,
 * centered on white. This overlay draws the same mark in the same spot, hides the native splash
 * (no visible seam), then fades the mark and the overlay away over the page. On the web it plays the same way on first load.
 */
import { SplashScreen } from '@capacitor/splash-screen';
import { useEffect, useRef, useState } from 'react';
import { isNative } from './native';

const LOGO_W = 120; // keep in sync with LaunchScreen.storyboard
const HOLD_MS = 350; // brief pause on the centered logo
const MOVE_MS = 650;
const WAIT_FOR_PAGE_MS = 2000;

export function Intro() {
  const [phase, setPhase] = useState<'hold' | 'move' | 'done'>('hold');
  const logoRef = useRef<HTMLImageElement>(null);
  const bgRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.body.classList.add('intro-running');
    // The overlay now covers the screen exactly like the native splash, so swap instantly.
    requestAnimationFrame(() => {
      if (isNative()) SplashScreen.hide({ fadeOutDuration: 0 }).catch(() => {});
    });

    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const started = Date.now();
    let timer: ReturnType<typeof setTimeout>;

    const finish = () => {
      setPhase('done');
      document.body.classList.remove('intro-running');
    };

    const go = () => {
      const target = document.querySelector<HTMLElement>('main .logo');
      const ready = target && target.getBoundingClientRect().width > 0;
      if (!ready && Date.now() - started < WAIT_FOR_PAGE_MS) {
        timer = setTimeout(go, 50);
        return;
      }
      const logo = logoRef.current;
      const bg = bgRef.current;
      if (!logo || !bg) return finish();
      setPhase('move');
      // The Track_Mark fades out over the page (it is not the same shape as the page's Logo).
      logo.style.opacity = '0';
      if (!reduced) logo.style.transform = 'translate(-50%, -50%) scale(1.08)';
      bg.style.opacity = '0';
      timer = setTimeout(finish, MOVE_MS + 30);
    };

    // Measure the target only after fonts settle, so the page does not shift under the landing logo.
    const fontsReady = (document as Document & { fonts?: { ready: Promise<unknown> } }).fonts?.ready ?? Promise.resolve();
    timer = setTimeout(() => {
      fontsReady.then(() => requestAnimationFrame(() => requestAnimationFrame(go)));
    }, HOLD_MS);
    return () => {
      clearTimeout(timer);
      document.body.classList.remove('intro-running');
    };
  }, []);

  if (phase === 'done') return null;
  return (
    <div className="intro" aria-hidden="true">
      <div ref={bgRef} className="intro-bg" style={{ transitionDuration: `${MOVE_MS}ms` }} />
      <img
        ref={logoRef}
        className="intro-logo"
        src="/track-mark.png"
        alt=""
        style={{ width: LOGO_W, transitionDuration: `${MOVE_MS}ms` }}
      />
    </div>
  );
}
