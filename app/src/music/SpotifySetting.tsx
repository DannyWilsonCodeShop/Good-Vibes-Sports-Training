import { useEffect, useState } from 'react';
import { connectSpotify, disconnectSpotify, isConnected } from './spotify';

export function SpotifySetting() {
  const [connected, setConnected] = useState(isConnected());
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const on = () => setConnected(isConnected());
    window.addEventListener('spotify-change', on);
    return () => window.removeEventListener('spotify-change', on);
  }, []);
  return (
    <>
      <div className="caps section-title">Music</div>
      <div className="switch-row">
        <span>
          Spotify
          <div className="muted tiny">{connected ? 'Connected · play, pause and skip during workouts' : 'Control your music from the workout screen (Premium)'}</div>
        </span>
        {connected ? (
          <button className="link danger" onClick={disconnectSpotify}>
            Disconnect
          </button>
        ) : (
          <button className="link" onClick={() => connectSpotify().catch((e: Error) => setError(e.message))}>
            Connect
          </button>
        )}
      </div>
      {error && <p className="small danger">{error}</p>}
    </>
  );
}
