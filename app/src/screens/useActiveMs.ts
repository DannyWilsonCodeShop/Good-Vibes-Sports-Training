import { useEffect, useRef, useState } from 'react';

/** Milliseconds of running time since mount, ticking every `tickMs`. It stands still while `paused` and continues on resume. */
export function useActiveMs(paused: boolean, tickMs = 250): number {
  const acc = useRef(0);
  const last = useRef(Date.now());
  const isPaused = useRef(paused);
  const [ms, setMs] = useState(0);
  useEffect(() => {
    const t = Date.now();
    if (paused && !isPaused.current) acc.current += t - last.current;
    if (!paused && isPaused.current) last.current = t;
    isPaused.current = paused;
    setMs(acc.current);
  }, [paused]);
  useEffect(() => {
    const id = setInterval(() => {
      if (isPaused.current) return;
      const t = Date.now();
      acc.current += t - last.current;
      last.current = t;
      setMs(acc.current);
    }, tickMs);
    return () => clearInterval(id);
  }, [tickMs]);
  return ms;
}
