import { useEffect, useRef, useState } from 'react';
import { ReminderDays } from '../components/ReminderDays';
import type { Weekday } from '../engine/coach/types';
import type { WorkoutReminderSettings } from '../engine/workoutReminders';
import { askReminderPermission, DENIED_TEXT, openPhoneSettings, reminderPermission, WEB_LINE, type ReminderPermission } from '../workoutReminderSchedule';
import { recordsCsv, saveFile } from '../engine/export';
import { STEP, type Unit } from '../engine/weightEngine';
import { todayLocal } from '../format';
import type { AppData } from '../store';
import { TRACKING_NOTICE } from '../legal';
import { SpotifySetting } from '../music/SpotifySetting';
import { AppleHealthSetting } from './AppleHealth';
import { DeleteAccount } from './DeleteAccount';
import { speak, unlockAudio } from '../coach/audio';
import { GoalPicker } from './WeeklyGoal';
import { VoicePicker } from './VoicePicker';

export function SettingsScreen({ data, onSignOut, onDeleted, onCoach, onPracticeTest, onCheckIn, onPhotos, onMyProgram }: { data: AppData; onSignOut: () => void; onDeleted: () => void; onCoach?: () => void; onPracticeTest?: () => void; onCheckIn?: () => void; onPhotos?: () => void; onMyProgram?: () => void }) {
  const { settings, setSettings, active, sync, user, sessions, heights } = data;
  const [exportMsg, setExportMsg] = useState<string | null>(null);
  const finished = sessions.filter((s) => s.finishedAt).length;
  const [first, setFirst] = useState(settings.profile?.firstName ?? user.firstName ?? '');
  const [last, setLast] = useState(settings.profile?.lastName ?? user.lastName ?? '');
  const [savingName, setSavingName] = useState(false);
  const [nameMsg, setNameMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function saveName() {
    const f = first.trim().slice(0, 50);
    const l = last.trim().slice(0, 50);
    if (!f) return;
    setSavingName(true);
    const { cognitoError } = await data.saveProfile(f, l);
    setFirst(f);
    setLast(l);
    setSavingName(false);
    setNameMsg(
      cognitoError
        ? { ok: false, text: 'Saved on this device. Your account will update next time.' }
        : { ok: true, text: 'Saved' },
    );
  }

  const rem: WorkoutReminderSettings = settings.workoutReminders ?? { on: false, time: '07:00' };
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const [perm, setPerm] = useState<ReminderPermission>('web');
  const [perDayOpen, setPerDayOpen] = useState(false);
  useEffect(() => {
    reminderPermission().then(setPerm);
    // Back from the iPhone settings: check again.
    const again = () => document.visibilityState === 'visible' && reminderPermission().then(setPerm);
    document.addEventListener('visibilitychange', again);
    return () => document.removeEventListener('visibilitychange', again);
  }, []);
  function saveRem(next: WorkoutReminderSettings) {
    setSettings({ ...settings, workoutReminders: next });
  }
  async function toggleRem() {
    const on = !rem.on;
    saveRem({ ...rem, on });
    if (!on) return;
    const r = await askReminderPermission();
    setPerm(r);
    // Save again so the reminders are scheduled now that they are allowed.
    if (r === 'granted') setSettings({ ...settingsRef.current, workoutReminders: { ...rem, on: true } });
  }
  const trainDays: Weekday[] = data.coachProfile?.days?.length ? data.coachProfile.days : [0, 1, 2, 3, 4, 5, 6];
  async function exportCsv() {
    await saveFile(`vybe-sports-records-${todayLocal()}.csv`, 'text/csv', recordsCsv(sessions, heights, data.bodyWeights, data.fitnessTests, data.checkIns));
    setExportMsg(`Exported ${finished} workouts, ${heights.length} jump measurements, ${data.fitnessTests.length} fitness tests and ${data.bodyWeights.length} weigh-ins.`);
  }

  const syncText =
    sync.state === 'syncing'
      ? 'Syncing…'
      : sync.state === 'offline'
        ? `Offline. ${sync.pending} change(s) will upload when you reconnect.`
        : sync.state === 'error'
          ? `Sync problem: ${sync.error}`
          : sync.pending
            ? `${sync.pending} change(s) waiting to upload`
            : sync.lastSync
              ? `Backed up · ${new Date(sync.lastSync).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`
              : 'Not synced yet';

  return (
    <>
      <h1>Settings</h1>

      <div className="caps section-title">Your name</div>
      <div className="card">
        <label className="field">
          First name
          <input
            value={first}
            maxLength={50}
            autoComplete="given-name"
            onChange={(e) => {
              setFirst(e.target.value);
              setNameMsg(null);
            }}
          />
        </label>
        <label className="field" style={{ marginTop: 12 }}>
          Last name
          <input
            value={last}
            maxLength={50}
            autoComplete="family-name"
            onChange={(e) => {
              setLast(e.target.value);
              setNameMsg(null);
            }}
          />
        </label>
        <button className="primary" style={{ marginTop: 12 }} disabled={!first.trim() || savingName} onClick={saveName}>
          {savingName ? 'Saving…' : 'Save name'}
        </button>
        {nameMsg && <p className={`small ${nameMsg.ok ? 'done-text' : 'muted'}`}>{nameMsg.text}</p>}
      </div>

      <div className="caps section-title">Setup</div>
      <div className="row">
        <span className="muted small">Go through the setup questions again.</span>
        <button className="link" onClick={() => setSettings({ ...settings, setupDone: false })}>
          Run setup again
        </button>
      </div>

      {onCoach && (
        <>
          <div className="caps section-title">Training guide</div>
          <div className="row">
            <span className="muted small">{data.program ? 'Answer the coach questions again and build a new program.' : 'Answer a few questions and get a plan.'}</span>
            <button className="link" onClick={onCoach}>
              {data.program ? 'Meet your coach' : 'Plan my training'}
            </button>
          </div>
          {data.program && onMyProgram && (
            <div className="row" style={{ marginTop: 10 }}>
              <span className="muted small">Weeks, tests, weigh-ins, photos and answers.</span>
              <button className="link" onClick={onMyProgram}>
                My Program
              </button>
            </div>
          )}
        </>
      )}

      {onPracticeTest && (
        <div className="row" style={{ marginTop: 10 }}>
          <span className="muted small">Push-ups, sit-ups and a 2-mile run.</span>
          <button className="link" onClick={onPracticeTest}>
            Take a practice fitness test
          </button>
        </div>
      )}
      {(onCheckIn || onPhotos) && (
        <div className="row" style={{ marginTop: 10 }}>
          <span className="muted small">Weight and photos, once a week.</span>
          <span style={{ display: 'flex', gap: 14 }}>
            {onCheckIn && <button className="link" onClick={onCheckIn}>Weekly check-in</button>}
            {onPhotos && <button className="link" onClick={onPhotos}>Progress photos</button>}
          </span>
        </div>
      )}
      <div className="caps section-title">Weekly goal</div>
      <GoalPicker value={settings.weeklyGoal} onPick={(n) => setSettings({ ...settings, weeklyGoal: n })} />

      <div className="caps section-title">Workout reminders</div>
      <div className="switch-row">
        <span>
          Remind me to train
          <div className="muted tiny">{rem.on ? 'On your training days' : 'Off'}</div>
        </span>
        <button className={`switch ${rem.on ? 'on' : ''}`} aria-label="Workout reminders" aria-pressed={rem.on} onClick={toggleRem} />
      </div>
      {rem.on && (
        <>
          <label className="rm-time">
            <span className="muted small">Time</span>
            <input type="time" aria-label="Reminder time" value={rem.time} onChange={(e) => e.target.value && saveRem({ ...rem, time: e.target.value })} />
          </label>
          <button type="button" className="link" style={{ marginTop: 8 }} aria-expanded={perDayOpen} onClick={() => setPerDayOpen(!perDayOpen)}>
            Different time on some days
          </button>
          {perDayOpen && <ReminderDays value={rem} days={trainDays} onChange={saveRem} />}
        </>
      )}
      {perm === 'web' && <p className="muted small">{WEB_LINE}</p>}
      {rem.on && perm === 'denied' && (
        <div className="row">
          <span className="muted small">{DENIED_TEXT}</span>
          <button className="link" onClick={openPhoneSettings}>
            Open iPhone settings
          </button>
        </div>
      )}
      <div className="caps section-title">Audio coach</div>
      <div className="switch-row">
        <span>
          Voice call-outs
          <div className="muted tiny">Exercise names, sets, weights, breaks</div>
        </span>
        <button
          className={`switch ${settings.voice ? 'on' : ''}`}
          aria-label="Voice call-outs"
          onClick={() => {
            unlockAudio();
            const voice = !settings.voice;
            setSettings({ ...settings, voice });
            if (voice) speak('Voice on.');
          }}
        />
      </div>
      <div className="switch-row">
        <span>
          Beeps
          <div className="muted tiny">3-2-1 countdowns and go</div>
        </span>
        <button className={`switch ${settings.beeps ? 'on' : ''}`} aria-label="Beeps" onClick={() => { unlockAudio(); setSettings({ ...settings, beeps: !settings.beeps }); }} />
      </div>
      <VoicePicker value={settings.voiceURI} onChange={(uri) => setSettings({ ...settings, voiceURI: uri })} />
      <div className="muted small" style={{ margin: '14px 0 8px' }}>Break between strength sets</div>
      <div className="segmented">
        {[0, 60, 90, 120, 180].map((sec) => (
          <button key={sec} className={settings.restSec === sec ? 'active' : ''} onClick={() => setSettings({ ...settings, restSec: sec })}>
            <strong>{sec === 0 ? 'Off' : sec < 120 ? `${sec}s` : `${sec / 60}m`}</strong>
          </button>
        ))}
      </div>
      <p className="muted tiny">Plyometrics uses its program timing: up to 2:00 between sets, none between exercises.</p>

      <SpotifySetting />
      <AppleHealthSetting data={data} />

      <div className="caps section-title">Export all records</div>
      <div className="card">
        <p className="muted small" style={{ marginTop: 0 }}>
          Every set, drill, vertical jump, fitness test and weigh-in with its date and numbers. The spreadsheet file opens in Excel, Numbers or Google Sheets.
        </p>
        <button className="primary" onClick={exportCsv} disabled={finished === 0 && heights.length === 0 && data.fitnessTests.length === 0 && data.bodyWeights.length === 0}>
          Export all records (CSV)
        </button>
        {exportMsg && <p className="small done-text">{exportMsg}</p>}
      </div>

      <div className="caps section-title">Units</div>
      <div className="segmented">
        {(['lb', 'kg'] as Unit[]).map((u) => (
          <button key={u} className={settings.unit === u ? 'active' : ''} disabled={!!active} onClick={() => setSettings({ ...settings, unit: u, barWeight: u === 'lb' ? 45 : 20 })}>
            <strong>{u}</strong>
            <span>
              ±{STEP[u]} {u}
            </span>
          </button>
        ))}
      </div>
      <label className="field" style={{ marginTop: 12 }}>
        Empty bar weight ({settings.unit})
        <input type="number" inputMode="decimal" value={settings.barWeight} onChange={(e) => setSettings({ ...settings, barWeight: Number(e.target.value) || 0 })} />
      </label>

      <div className="caps section-title">Plyometric program</div>
      <div className="row">
        <span className="muted small">Run {settings.jumpRun}. Restart begins again at week 1.</span>
        <button
          className="link"
          disabled={active?.type === 'jump'}
          onClick={() => confirm('Restart the plyometric program at week 1?') && setSettings({ ...settings, jumpRun: settings.jumpRun + 1 })}
        >
          Restart
        </button>
      </div>

      <div className="caps section-title">Account</div>
      <div className="card">
        <strong>{user.name ?? user.email}</strong>
        {user.name && <div className="muted small">{user.email}</div>}
        <div className={`sync ${sync.state === 'error' ? 'error' : ''}`} style={{ marginTop: 8 }}>
          {syncText}
        </div>
        <div className="row" style={{ marginTop: 8 }}>
          <button className="link" onClick={() => data.syncNow()}>
            Sync now
          </button>
          <button className="link danger" onClick={onSignOut}>
            Sign out
          </button>
        </div>
      </div>

      <div className="caps section-title">About</div>
      <p className="muted small">{TRACKING_NOTICE}</p>
      <p className="small">
        <a className="link" href="https://dezxq17lmelb4.cloudfront.net/privacy.html" target="_blank" rel="noreferrer">
          Privacy policy
        </a>
        {' · '}
        <a className="link" href="https://dezxq17lmelb4.cloudfront.net/support.html" target="_blank" rel="noreferrer">
          Support
        </a>
      </p>
      <DeleteAccount data={data} onDeleted={onDeleted} />
    </>
  );
}
