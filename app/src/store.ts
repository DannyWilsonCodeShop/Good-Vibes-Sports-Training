import type { WorkoutReminderSettings } from './engine/workoutReminders';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchAll, putDocs, type Doc } from './aws/api';
import { SessionExpired, updateProfile, type User } from './aws/auth';
import { mergeDocs } from './aws/merge';
import { DEFAULT_PLANS, type DayPlan } from './data/exercises';
import { bodyWeightSk, heightSk, sessionSk, type BodyWeight, type JumpHeight, type Session } from './engine/types';
import {
  checkInSk,
  COACH_PROFILE_SK,
  COACH_PROGRAM_SK,
  COACH_WEEK_PREFIX,
  fitnessTestSk,
  photoSk,
  programWeekSk,
  type CheckInRecord,
  type CoachProfile,
  type FitnessTestRecord,
  type PhotoRecord,
  type Program,
  type ProgramWeek,
} from './engine/coach/types';
import type { GoalId, Unit } from './engine/weightEngine';

/**
 * Local-first data. Every change is saved on the device right away and queued in an outbox;
 * the outbox uploads to DynamoDB (through the API) when online, then the latest server copy
 * is merged back in. Data is stored per signed-in user.
 */

export interface Settings {
  unit: Unit;
  goal: GoalId;
  /** Empty barbell weight, for the per-side display. */
  barWeight: number;
  /** Plyometric program run number; restarting the program starts a new run. */
  jumpRun: number;
  /** Workouts per week to aim for (any type). */
  weeklyGoal: number;
  /** Audio coach: spoken call-outs and beeps. */
  voice: boolean;
  beeps: boolean;
  /** Break between strength sets and exercises, in seconds (0 = off). */
  restSec: number;
  /** Save finished workouts to Apple Health (iPhone app only). */
  appleHealth: boolean;
  /** Run distance unit (default follows lb -> mi, kg -> km). */
  runUnit?: 'mi' | 'km';
  /** Legacy generated-voice identifier. Read for saved-data compatibility and otherwise ignored. */
  voiceURI?: string;
  /** Setup wizard finished. */
  setupDone?: boolean;
  /** Setup wizard step to resume at (StepId). */
  setupStep?: string;
  /** Coach launch version the user has seen (COACH_LAUNCH_VERSION). */
  coachLaunch?: number;
  /** First and last name (also stored on the Cognito user). */
  profile?: { firstName: string; lastName: string };
  /** Workout reminders (Requirement 23); off unless the Coach or Settings turns them on. */
  workoutReminders?: WorkoutReminderSettings;
}

export const DEFAULT_SETTINGS: Settings = { unit: 'lb', goal: 'strength', barWeight: 45, jumpRun: 1, weeklyGoal: 5, voice: true, beeps: true, restSec: 90, appleHealth: false };

export type SyncState = 'idle' | 'syncing' | 'offline' | 'error';

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function usePersisted<T>(key: string, fallback: T) {
  const [value, setValue] = useState<T>(() => load(key, fallback));
  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(value));
  }, [key, value]);
  return [value, setValue] as const;
}

export function useAppData(user: User, onSessionExpired: () => void) {
  const prefix = `gv.${user.sub}.`;
  const [docs, setDocs] = usePersisted<Record<string, Doc>>(prefix + 'docs', {});
  const [outbox, setOutbox] = usePersisted<string[]>(prefix + 'outbox', []);
  const [active, setActive] = usePersisted<Session | null>(prefix + 'active', null);
  const [sync, setSync] = useState<{ state: SyncState; lastSync?: number; error?: string }>({ state: 'idle' });

  // True once the first sync attempt has finished (success or failure), so screens can wait for server settings.
  const [loaded, setLoaded] = useState(false);
  const docsRef = useRef(docs);
  const outboxRef = useRef(outbox);
  docsRef.current = docs;
  outboxRef.current = outbox;
  const busy = useRef(false);

  const write = useCallback(
    (sk: string, data: unknown | null) => {
      const doc: Doc = data === null ? { sk, updatedAt: Date.now(), deleted: true } : { sk, updatedAt: Date.now(), data };
      setDocs((d) => ({ ...d, [sk]: doc }));
      setOutbox((o) => (o.includes(sk) ? o : [...o, sk]));
    },
    [setDocs, setOutbox],
  );

  const syncNow = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setSync((s) => ({ ...s, state: 'syncing' }));
    try {
      const pending = outboxRef.current.map((sk) => docsRef.current[sk]).filter(Boolean);
      if (pending.length) {
        await putDocs(pending);
        const sent = new Map(pending.map((d) => [d.sk, d.updatedAt]));
        // Only clear docs that did not change again while uploading.
        setOutbox((o) => o.filter((sk) => sent.get(sk) !== docsRef.current[sk]?.updatedAt));
      }
      const remote = await fetchAll();
      setDocs((d) => mergeDocs(d, remote));
      setSync({ state: 'idle', lastSync: Date.now() });
    } catch (e) {
      if (e instanceof SessionExpired) {
        onSessionExpired();
        return;
      }
      const offline = typeof navigator !== 'undefined' && !navigator.onLine;
      setSync((s) => ({ ...s, state: offline ? 'offline' : 'error', error: offline ? undefined : String((e as Error).message) }));
    } finally {
      busy.current = false;
      setLoaded(true);
    }
  }, [onSessionExpired, setDocs, setOutbox]);

  // Sync on start, when back online, every minute, and shortly after changes.
  useEffect(() => {
    syncNow();
    const onOnline = () => syncNow();
    window.addEventListener('online', onOnline);
    const t = setInterval(syncNow, 60_000);
    return () => {
      window.removeEventListener('online', onOnline);
      clearInterval(t);
    };
  }, [syncNow]);
  useEffect(() => {
    if (outbox.length === 0) return;
    const t = setTimeout(syncNow, 1500);
    return () => clearTimeout(t);
  }, [outbox, syncNow]);

  const live = <T,>(prefixSk: string) =>
    Object.values(docs)
      .filter((d) => d.sk.startsWith(prefixSk) && !d.deleted && d.data)
      .map((d) => d.data as T);

  const settings = useMemo(() => ({ ...DEFAULT_SETTINGS, ...((docs.SETTINGS?.data as Partial<Settings>) ?? {}) }), [docs]);
  const plans = useMemo(() => (docs.PLANS?.data as DayPlan[] | undefined) ?? DEFAULT_PLANS, [docs]);
  const sessions = useMemo(() => live<Session>('SESSION#'), [docs]);
  const heights = useMemo(() => live<JumpHeight>('JUMPHT#'), [docs]);
  const bodyWeights = useMemo(() => live<BodyWeight>('BODYWT#'), [docs]);
  const coachProfile = useMemo(() => (docs[COACH_PROFILE_SK]?.deleted ? undefined : (docs[COACH_PROFILE_SK]?.data as CoachProfile | undefined)), [docs]);
  const program = useMemo(() => (docs[COACH_PROGRAM_SK]?.deleted ? undefined : (docs[COACH_PROGRAM_SK]?.data as Program | undefined)), [docs]);
  const programWeeks = useMemo(() => live<ProgramWeek>(COACH_WEEK_PREFIX).sort((a, b) => a.n - b.n), [docs]);
  const fitnessTests = useMemo(() => live<FitnessTestRecord>('PTTEST#').sort((a, b) => a.date.localeCompare(b.date)), [docs]);
  const checkIns = useMemo(() => live<CheckInRecord>('CHECKIN#').sort((a, b) => a.weekStart.localeCompare(b.weekStart)), [docs]);
  const photos = useMemo(() => live<PhotoRecord>('PHOTO#').sort((a, b) => a.date.localeCompare(b.date)), [docs]);
  // First name: profile in settings, else the Cognito name.
  const firstName = settings.profile?.firstName || user.firstName || undefined;

  return {
    user,
    loaded,
    hasSavedSettings: !!docs.SETTINGS?.data,
    settings,
    setSettings: (s: Settings) => write('SETTINGS', s),
    /**
     * Save names to settings first (works offline), then to Cognito. A Cognito failure
     * (e.g. offline) is returned as `cognitoError` and the names stay in settings.
     */
    saveProfile: async (first: string, last: string): Promise<{ cognitoError?: Error }> => {
      const profile = { firstName: first.trim(), lastName: last.trim() };
      write('SETTINGS', { ...settings, profile });
      try {
        await updateProfile(profile.firstName, profile.lastName);
        return {};
      } catch (e) {
        if (e instanceof SessionExpired) onSessionExpired();
        return { cognitoError: e as Error };
      }
    },
    plans,
    setPlans: (p: DayPlan[]) => write('PLANS', p),
    sessions,
    saveSession: (s: Session) => write(sessionSk(s), s),
    deleteSession: (s: Session) => write(sessionSk(s), null),
    heights,
    saveHeight: (h: JumpHeight) => write(heightSk(h), h),
    deleteHeight: (h: JumpHeight) => write(heightSk(h), null),
    bodyWeights,
    saveBodyWeight: (b: BodyWeight) => write(bodyWeightSk(b), b),
    deleteBodyWeight: (b: BodyWeight) => write(bodyWeightSk(b), null),
    coachProfile,
    saveCoachProfile: (p: CoachProfile) => write(COACH_PROFILE_SK, p),
    deleteCoachProfile: () => write(COACH_PROFILE_SK, null),
    program,
    saveProgram: (p: Program) => write(COACH_PROGRAM_SK, p),
    programWeeks,
    saveProgramWeek: (w: ProgramWeek) => write(programWeekSk(w.programId, w.n), w),
    saveProgramWeeks: (ws: ProgramWeek[]) => ws.forEach((w) => write(programWeekSk(w.programId, w.n), w)),
    /** Removes the program and all of its weeks. */
    deleteProgram: () => {
      for (const d of Object.values(docs)) {
        if (d.sk.startsWith(COACH_WEEK_PREFIX) && !d.deleted) write(d.sk, null);
      }
      write(COACH_PROGRAM_SK, null);
    },
    fitnessTests,
    saveFitnessTest: (t: FitnessTestRecord) => write(fitnessTestSk(t), t),
    deleteFitnessTest: (t: FitnessTestRecord) => write(fitnessTestSk(t), null),
    checkIns,
    saveCheckIn: (c: CheckInRecord) => write(checkInSk(c), c),
    photos,
    savePhoto: (p: PhotoRecord) => write(photoSk(p), p),
    /** Removes the record only; the file in S3 is deleted separately. */
    deletePhoto: (p: PhotoRecord) => write(photoSk(p), null),
    firstName,
    active,
    setActive,
    sync: { ...sync, pending: outbox.length },
    syncNow,
    exportData: () => ({ settings, plans, sessions, heights, bodyWeights, coachProfile, program, programWeeks, fitnessTests, checkIns, photos }),
  };
}

export type AppData = ReturnType<typeof useAppData>;

/** Remove everything stored on this device for a user. */
export function clearLocalData(sub: string): void {
  const prefix = `gv.${sub}.`;
  for (const k of Object.keys(localStorage)) if (k.startsWith(prefix)) localStorage.removeItem(k);
}

export function newId(): string {
  return crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
