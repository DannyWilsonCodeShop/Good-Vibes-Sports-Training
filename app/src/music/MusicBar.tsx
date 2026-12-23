import { useEffect, useState } from 'react';
import { isConnected, nextTrack, nowPlaying, pause, play, previousTrack, type ControlResult, type NowPlaying } from './spotify';

/** Compact Spotify controls in the workout. Hidden until Spotify is connected in Settings. */
export function MusicBar() {
  const [connected, setConnected] = useState(isConnected());
  const [np, setNp] = useState<NowPlaying | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    const on = () => setConnected(isConnected());
    window.addEventListener('spotify-change', on);
    return () => window.removeEventListener('spotify-change', on);
  }, []);

  useEffect(() => {
    if (!connected) return;
    let alive = true;
    const tick = () => nowPlaying().then((x) => alive && setNp(x)).catch(() => {});
    tick();
    const t = setInterval(tick, 5000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [connected]);

  if (!connected) return null;

  async function run(fn: () => Promise<ControlResult>, optimistic?: Partial<NowPlaying>) {
    if (optimistic && np) setNp({ ...np, ...optimistic });
    const res = await fn();
    setMsg(res.ok ? null : res.message);
    setTimeout(() => nowPlaying().then(setNp).catch(() => {}), 600);
  }

  return (
    <div className="music">
      {np?.art ? <img src={np.art} alt="" /> : <span className="music-logo">♫</span>}
      <div className="music-text">
        <div className="music-title">{np ? np.title : 'Spotify'}</div>
        <div className="music-sub">{msg ?? (np ? np.artist : 'Open Spotify and start a song')}</div>
      </div>
      <button aria-label="Previous song" onClick={() => run(previousTrack)}>
        ⏮
      </button>
      <button
        aria-label={np?.playing ? 'Pause' : 'Play'}
        className="music-play"
        onClick={() => run(np?.playing ? pause : play, { playing: !np?.playing })}
      >
        {np?.playing ? '⏸' : '▶'}
      </button>
      <button aria-label="Next song" onClick={() => run(nextTrack)}>
        ⏭
      </button>
    </div>
  );
}
