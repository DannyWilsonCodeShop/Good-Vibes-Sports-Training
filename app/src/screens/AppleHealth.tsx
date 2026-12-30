import { BRAND_NAME } from '../brand';
import { useEffect, useState } from 'react';
import { healthAvailable, requestHealth } from '../health';
import type { AppData } from '../store';

/** Settings switch for saving workouts to Apple Health. Shown only in the iPhone app. */
export function AppleHealthSetting({ data }: { data: AppData }) {
  const { settings, setSettings } = data;
  const [available, setAvailable] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    healthAvailable().then(setAvailable);
  }, []);
  if (!available) return null;

  async function toggle() {
    setMsg(null);
    if (settings.appleHealth) {
      setSettings({ ...settings, appleHealth: false });
      return;
    }
    const granted = await requestHealth();
    if (granted) setSettings({ ...settings, appleHealth: true });
    else setMsg(`Not allowed. To turn it on, open the Health app → your profile → Apps → ${BRAND_NAME}, and allow Workouts.`);
  }

  return (
    <>
      <div className="caps section-title">Apple Health</div>
      <div className="switch-row">
        <span>
          Save workouts to Apple Health
          <div className="muted tiny">Workout type, start and end time. Nothing is read from Health.</div>
        </span>
        <button className={`switch ${settings.appleHealth ? 'on' : ''}`} aria-label="Save workouts to Apple Health" onClick={toggle} />
      </div>
      {msg && <p className="small danger">{msg}</p>}
    </>
  );
}
