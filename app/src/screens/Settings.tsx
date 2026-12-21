import { useState } from 'react';
import { recordsCsv, saveFile } from '../engine/export';
import { STEP, type Unit } from '../engine/weightEngine';
import { todayLocal } from '../format';
import type { AppData } from '../store';
import { TRACKING_NOTICE } from '../legal';
import { GoalPicker } from './WeeklyGoal';

export function SettingsScreen({ data, onSignOut }: { data: AppData; onSignOut: () => void }) {
  const { settings, setSettings, active, sync, user, sessions, heights } = data;
  const [exportMsg, setExportMsg] = useState<string | null>(null);
  const finished = sessions.filter((s) => s.finishedAt).length;

  async function exportCsv() {
    await saveFile(`vybe-sports-records-${todayLocal()}.csv`, 'text/csv', recordsCsv(sessions, heights));
    setExportMsg(`Exported ${finished} workouts and ${heights.length} jump measurements.`);
  }
  async function exportJson() {
    await saveFile(`vybe-sports-backup-${todayLocal()}.json`, 'application/json', JSON.stringify(data.exportData(), null, 2));
    setExportMsg('Full backup exported.');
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

      <div className="caps section-title">Weekly goal</div>
      <GoalPicker value={settings.weeklyGoal} onPick={(n) => setSettings({ ...settings, weeklyGoal: n })} />

      <div className="caps section-title">Export all records</div>
      <div className="card">
        <p className="muted small" style={{ marginTop: 0 }}>
          Every set, drill and vertical jump with its date, weight, reps and time. The spreadsheet file opens in Excel, Numbers or Google Sheets.
        </p>
        <div className="stack">
          <button className="primary" onClick={exportCsv} disabled={finished === 0 && heights.length === 0}>
            Export spreadsheet (CSV)
          </button>
          <button className="secondary" onClick={exportJson}>
            Export full backup (JSON)
          </button>
        </div>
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
    </>
  );
}
