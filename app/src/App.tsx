import { useCallback, useEffect, useRef, useState } from 'react';
import { currentUser, signOut, type User } from './aws/auth';
import { App as CapApp } from '@capacitor/app';
import { loadConfig } from './aws/config';
import { handleSpotifyCallback } from './music/spotify';
import type { Session, TrainingType } from './engine/types';
import { begin, finish } from './engine/wizard';
import { buildHoops } from './engine/session';
import { buildCalisthenicsSession } from './engine/calisthenics';
import { startTarget, type StartTarget } from './engine/coach/startTarget';
import { planCaliDrills } from './engine/coach/caliPlan';
import { displayWeeks } from './engine/coach/myProgram';
import type { PlannedWorkout } from './engine/coach/types';
import { elapsedSec, simplify } from './engine/run';
import { RunScreen } from './run/RunScreen';
import { IntervalRun, IntervalStart } from './run/IntervalRun';
import { RunSetup } from './run/RunSetup';
import { finishedIntervals } from './engine/intervals';
import { AuthScreen } from './screens/AuthScreen';
import { CalisthenicsSetup } from './screens/CalisthenicsSetup';
import { HoopsSetup } from './screens/HoopsSetup';
import { YogaSetup } from './screens/YogaSetup';
import { YogaPlayer } from './screens/YogaPlayer';
import { buildYogaSession, finishYogaSession } from './engine/yoga';
import { Today } from './screens/Today';
import { useProgramDaily } from './useProgramDaily';
import { localDate, markDone, weekFor } from './engine/coach/adapt';
import { dayPlan, isNewDay, showsToday, TODAY_FLAG_KEY, todayView } from './engine/coach/today';
import { JumpSetup } from './screens/JumpSetup';
import { ExerciseProgress, ProgressTab, SessionDetail } from './screens/Progress';
import { SettingsScreen } from './screens/Settings';
import { CheckIn } from './screens/CheckIn';
import { Photos } from './screens/Photos';
import { mondayOf, type SetupStepId } from './screens/setupSteps';
import { MyProgram } from './screens/MyProgram';
import { rebuildFuture } from './engine/coach/program';
import { COACH_LAUNCH_VERSION, shouldLaunchCoach } from './engine/coach/launch';
import { defaultProfile, type CoachProfile } from './engine/coach/types';
import { todayLocal } from './format';
import { watchPhotoQueue } from './aws/photos';
import { SetupWizard } from './screens/SetupWizard';
import { Setup } from './screens/Setup';
import { nextDay, StrengthSetup } from './screens/StrengthSetup';
import { FitnessTest } from './screens/FitnessTest';
import { loadTestState, type TestKind } from './engine/coach/fitnessTest';
import { testReminders } from './engine/coach/due';
import { scheduleTestReminders } from './testReminders';
import { workoutReminders } from './engine/workoutReminders';
import { listenForReminderTap, scheduleWorkoutReminders } from './workoutReminderSchedule';
import { OpenPlay } from './screens/OpenPlay';
import { finishOpenPlaySession } from './engine/openplay';
import { Summary } from './screens/Summary';
import { HomeTrack } from './screens/HomeTrack';
import { Wizard } from './screens/Wizard';
import { beep, unlockAudio } from './coach/audio';
import { playSequence } from './coach/recordedAudio';
import { weeklyStats } from './engine/weekly';
import { earnedBadges, newBadges } from './engine/awards';
import { Awards } from './screens/Awards';
import { saveToHealth } from './health';
import { cancelRestReminder } from './native';
import { newId, useAppData } from './store';
import { PlanTabIcon, SettingsTabIcon, TodayTabIcon } from './components/Icons';

// Today (Home), My plan (the My Program screen, with History and Badges) and Settings.
type Tab = 'train' | 'plan' | 'settings';

export default function App() {
  const [ready, setReady] = useState<'loading' | 'ok' | string>('loading');
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    if (window.location.pathname === '/spotify-callback') {
      handleSpotifyCallback(window.location.href)
        .catch((e: Error) => alert(e.message))
        .finally(() => window.history.replaceState(null, '', '/'));
    }
    const sub = CapApp.addListener('appUrlOpen', ({ url }) => {
      handleSpotifyCallback(url).catch((e: Error) => alert(e.message));
    });
    return () => {
      sub.then((h) => h.remove()).catch(() => {});
    };
  }, []);

  useEffect(() => {
    loadConfig()
      .then(() => {
        setUser(currentUser());
        setReady('ok');
      })
      .catch((e: Error) => setReady(e.message));
  }, []);

  if (ready === 'loading') return null;
  if (ready !== 'ok')
    return (
      <main>
        <h1>Setup needed</h1>
        <p className="error">{ready}</p>
      </main>
    );
  if (!user) return <AuthScreen onSignedIn={setUser} />;
  return <SignedIn key={user.sub} user={user} onSignedOut={() => setUser(null)} />;
}

function SignedIn({ user, onSignedOut }: { user: User; onSignedOut: () => void }) {
  const expired = useCallback(() => {
    signOut().finally(onSignedOut);
  }, [onSignedOut]);
  const data = useAppData(user, expired);
  const [tab, setTab] = useState<Tab>('train');
  const [setup, setSetup] = useState<TrainingType | null>(null);
  const [setupDay, setSetupDay] = useState<string | undefined>(undefined);
  // Set when a planned session opens a setup screen directly (Open play, Run, Speed run).
  const [setupTarget, setSetupTarget] = useState<StartTarget | null>(null);
  const [hidden, setHidden] = useState(false);
  const [summary, setSummary] = useState<{ session: Session; before: Session[]; newBadgeIds: string[] } | null>(null);
  const [awardsOpen, setAwardsOpen] = useState(false);
  const [exKey, setExKey] = useState<string | null>(null);
  const [jumpProgressOpen, setJumpProgressOpen] = useState(false);
  const [openSession, setOpenSession] = useState<Session | null>(null);

  // Setup wizard mode, decided once settings have loaded: the full wizard for new users, only the name
  // step for existing users without a first name, none otherwise. Locked while the wizard is open.
  // 'coach' = the Coach conversation (brand-new users, and resuming it); 'full' = the older setup wizard ("Run setup again").
  const [setupMode, setSetupMode] = useState<'coach' | 'full' | 'name' | null | undefined>(undefined);
  const [coachOpen, setCoachOpen] = useState(false);
  // The History (Progress) screen opened from My plan, and the Setup step it opens at ('plan' = build a new program).
  const [historyOpen, setHistoryOpen] = useState(false);
  const [coachStart, setCoachStart] = useState<SetupStepId | undefined>(undefined);
  // Set when the answers are being edited from My Program: the program and answers at that moment.
  const editRef = useRef<{ programId: string; key: string } | null>(null);
  const answersKey = (p: CoachProfile) => JSON.stringify({ ...p, step: undefined, updatedAt: undefined });
  const closeCoach = () => {
    // Closing the Setup counts as seeing the one-time launch.
    if (data.settings.coachLaunch !== COACH_LAUNCH_VERSION) data.setSettings({ ...data.settings, coachLaunch: COACH_LAUNCH_VERSION });
    setCoachOpen(false);
    setCoachStart(undefined);
  };
  const editAnswers = () => {
    editRef.current = data.program && data.coachProfile ? { programId: data.program.id, key: answersKey(data.coachProfile) } : null;
    setCoachStart(undefined);
    setCoachOpen(true);
  };
  const newProgram = () => {
    editRef.current = null;
    setCoachStart('plan');
    setCoachOpen(true);
  };
  // The weekly check-in that is open (opened from Today, My Program or Settings) and the progress photos view.
  const [checkInFor, setCheckInFor] = useState<{ weekStart: string; kind: 'start' | 'weekly' | 'end' } | null>(null);
  const [photosOpen, setPhotosOpen] = useState(false);
  // Upload queued progress photos now, and again when the device comes online or the app returns to the foreground.
  useEffect(() => watchPhotoQueue(), []);
  // The scheduled Physical Fitness Test that is open (pre, benchmark or post); a legacy in-progress test may resume after a reload.
  const [testKind, setTestKind] = useState<TestKind | null>(() => loadTestState(user.sub)?.kind ?? null);
  const { settings: st, loaded, sessions, heights, bodyWeights, hasSavedSettings, firstName } = data;
  useEffect(() => {
    if (!loaded) return;
    if (setupMode === undefined) {
      // One-time Setup launch for everyone without an active Program (Requirement 13).
      const launch = shouldLaunchCoach(st, data.program);
      if (st.setupDone) {
        setSetupMode(null);
        if (launch) {
          // Existing-user mode: saved name, units, voice, Health and Spotify settings are kept and those steps skipped.
          editRef.current = null;
          setCoachStart(undefined);
          setCoachOpen(true);
        }
      } else if (st.setupStep === 'coach') setSetupMode('coach'); // resuming the Coach
      else if (st.setupDone === false || st.setupStep) setSetupMode('full'); // "Run setup again" or resuming
      else if (sessions.length || heights.length || bodyWeights.length || hasSavedSettings) setSetupMode(launch ? 'coach' : firstName ? null : 'name');
      else setSetupMode('coach');
    } else if (setupMode === null && st.setupDone === false) setSetupMode('full');
  }, [loaded, setupMode, st.setupDone, st.setupStep, sessions.length, heights.length, bodyWeights.length, hasSavedSettings, firstName]);

  // Daily Program upkeep, and the Today screen once per calendar day on app open (Requirement 5.1, 5.5).
  const daily = useProgramDaily(data);
  const [todayOpen, setTodayOpen] = useState(false);
  const todayDecided = useRef(false);
  useEffect(() => {
    if (!loaded || !daily.ready || setupMode === undefined || todayDecided.current) return;
    todayDecided.current = true;
    if (setupMode !== null || coachOpen || data.active || testKind) return;
    const day = todayLocal();
    try {
      if (!isNewDay(localStorage.getItem(TODAY_FLAG_KEY(user.sub)), day)) return;
      const dp = dayPlan(data.program, data.programWeeks, data.sessions, data.fitnessTests, data.checkIns, day);
      if (!dp || !showsToday(todayView(dp))) return;
      localStorage.setItem(TODAY_FLAG_KEY(user.sub), day);
      setTodayOpen(true);
    } catch {
      /* storage unavailable: skip Today */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, daily.ready, setupMode]);
  // After the answers were edited from My Program, rebuild the weeks that have not started (Requirements 2.4, 6.4).
  // Runs when the Setup closes, so it sees the saved answers. A new program (different id) is left alone.
  useEffect(() => {
    const e = editRef.current;
    if (coachOpen || !e) return;
    editRef.current = null;
    const { program, coachProfile, programWeeks } = data;
    if (!program || program.id !== e.programId || !coachProfile || answersKey(coachProfile) === e.key) return;
    const ws = programWeeks.filter((w) => w.programId === program.id);
    const next = rebuildFuture(program, ws, coachProfile, data.sessions, todayLocal());
    const changed = next.filter((w, i) => JSON.stringify(w) !== JSON.stringify(ws[i]));
    if (changed.length) data.saveProgramWeeks(changed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coachOpen]);
  // Reminders for scheduled fitness tests: 8:00 the day before and the day of (iPhone app).
  useEffect(() => {
    if (!loaded) return;
    scheduleTestReminders(testReminders(data.program, data.programWeeks, new Date()));
  }, [loaded, data.program, data.programWeeks]);

  // Workout reminders for the next 14 days (Requirement 23). Rescheduled when the plan, settings, Program status,
  // finished sessions or the day change. `dayStamp` changes when the app comes back on a new day.
  const [dayStamp, setDayStamp] = useState(todayLocal());
  useEffect(() => {
    const check = () => setDayStamp(todayLocal());
    const sub = CapApp.addListener('appStateChange', (s) => s.isActive && check());
    document.addEventListener('visibilitychange', check);
    return () => {
      document.removeEventListener('visibilitychange', check);
      sub.then((h) => h.remove()).catch(() => {});
    };
  }, []);
  const finishedCount = data.sessions.reduce((n, s) => n + (s.finishedAt ? 1 : 0), 0);
  useEffect(() => {
    if (!data.loaded) return;
    scheduleWorkoutReminders(
      workoutReminders({
        program: data.program,
        weeks: data.programWeeks,
        sessions: data.sessions,
        checkIns: data.checkIns,
        tests: data.fitnessTests,
        profileDays: data.coachProfile?.days ?? [],
        settings: data.settings.workoutReminders,
        now: new Date(),
      }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.loaded, data.program, data.programWeeks, data.coachProfile, data.settings.workoutReminders, finishedCount, data.checkIns, data.fitnessTests, dayStamp]);
  // Tapping a workout reminder opens the Today screen.
  useEffect(
    () =>
      listenForReminderTap(() => {
        setTab('train');
        setTodayOpen(true);
      }),
    [],
  );
  useEffect(() => {
    // Braces matter: newer browsers return a Promise from scrollTo, which React rejects as a cleanup.
    window.scrollTo(0, 0);
  }, [tab, setup, summary, exKey, openSession, awardsOpen, hidden, data.active?.id, historyOpen]);

  // `override` is an Open play session already finished by its notes step.
  function finishActive(override?: Session) {
    const a = override ?? data.active;
    if (!a) return;
    cancelRestReminder();
    const t = Date.now();
    const done: Session =
      a.mode === 'openplay'
        ? { ...(a.finishedAt ? a : finishOpenPlaySession(a, new Date(t))), weeklyGoal: data.settings.weeklyGoal }
        : a.mode === 'yoga' && a.yoga
        ? { ...(a.finishedAt ? a : finishYogaSession(a, t)), weeklyGoal: data.settings.weeklyGoal }
        : a.type === 'run' && a.runData
        ? {
            ...a,
            finishedAt: new Date(t).toISOString(),
            durationSec: Math.round(elapsedSec(a.runData, Date.parse(a.startedAt), t)),
            runData: { ...a.runData, points: simplify(a.runData.points), last: undefined, pausedAt: undefined },
            ...(a.intervals ? { intervals: finishedIntervals(a.intervals, elapsedSec(a.runData, Date.parse(a.startedAt), t)) } : {}),
            weeklyGoal: data.settings.weeklyGoal,
          }
        : { ...finish(a, t), weeklyGoal: data.settings.weeklyGoal, rest: undefined };
    const week = weeklyStats([...data.sessions, done], data.settings.weeklyGoal, new Date(), 1)[0];
    if (data.settings.beeps) beep('done');
    const now = new Date(t);
    const gained = newBadges(
      earnedBadges(data.sessions, data.heights, data.bodyWeights, data.settings.unit, now, data.settings.weeklyGoal),
      earnedBadges([...data.sessions, done], data.heights, data.bodyWeights, data.settings.unit, now, data.settings.weeklyGoal),
    );
    if (data.settings.voice) {
      const completionCues = [
        ...(a.mode === 'yoga' ? (['flow-complete'] as const) : a.intervals ? (['intervals-complete'] as const) : []),
        'workout-saved',
        ...(week.count >= week.goal ? (['weekly-goal-met'] as const) : []),
      ] as const;
      // Start after the workout screen unmounts so its cleanup cannot cancel the completion sequence.
      setTimeout(() => void playSequence(completionCues), 0);
    }
    if (data.settings.appleHealth) saveToHealth(done);
    setSummary({ session: done, before: data.sessions, newBadgeIds: gained });
    data.saveSession(done);
    // A finished workout of the planned type marks that Planned_Workout done; an unplanned one marks nothing (5.7).
    const { program: prog, programWeeks } = data;
    if (prog && prog.status === 'active' && done.finishedAt) {
      const w = weekFor(programWeeks.filter((x) => x.programId === prog.id), localDate(done.finishedAt));
      const marked = w && markDone(w, done);
      if (w && marked && marked !== w) data.saveProgramWeeks([marked]);
    }
    data.setActive(null);
    setSetup(null);
    setHidden(false);
  }

  // Start a Planned_Workout directly, with no choice screen (Requirement 14).
  function startPlanned(item: PlannedWorkout) {
    const prog = data.program;
    const shown = prog ? displayWeeks(data.programWeeks.filter((w) => w.programId === prog.id), data.sessions, data.fitnessTests, data.checkIns) : [];
    const cali = item.type === 'calisthenics' ? planCaliDrills(shown, data.coachProfile ?? defaultProfile(data.settings.weeklyGoal), todayLocal()).get(item.id) : undefined;
    // The item's week phase and its place in that phase (for the interval plan).
    const itemWeek = shown.find((w) => w.items.some((i) => i.id === item.id));
    const phaseWeeks = itemWeek ? shown.filter((w) => w.phase === itemWeek.phase) : [];
    const intervalWeek = itemWeek ? { phase: itemWeek.phase, weekInPhase: phaseWeeks.filter((w) => w.n <= itemWeek.n).length, phaseWeeks: phaseWeeks.length } : undefined;
    const target = startTarget(item, { strengthDay: data.plans.length ? nextDay(data.plans, data.sessions).name : undefined, cali, intervalWeek });
    if (!target) return;
    setTodayOpen(false);
    setTab('train');
    setHidden(false);
    setSetupDay(undefined);
    setSetupTarget(null);
    const now = new Date();
    switch (target.kind) {
      case 'yoga':
        unlockAudio();
        data.setActive(buildYogaSession(target.flow, newId(), now));
        setSetup(null);
        break;
      case 'hoops':
        if (target.mode === 'drills') {
          unlockAudio();
          data.setActive(begin(buildHoops({ id: newId(), now }), now.getTime()));
          setSetup(null);
        } else {
          setSetupTarget(target);
          setSetup('hoops');
        }
        break;
      case 'calisthenics':
        unlockAudio();
        data.setActive(begin(buildCalisthenicsSession(target.drills, newId(), now, true), now.getTime()));
        setSetup(null);
        break;
      case 'run':
        setSetupTarget(target);
        setSetup('run');
        break;
      case 'strength':
        setSetupDay(target.day);
        setSetup('strength');
        break;
      case 'jump':
        setSetup('jump');
        break;
    }
  }

  if (!loaded || setupMode === undefined || !daily.ready) return null;
  if (setupMode === 'coach')
    return (
      <main className="wizard-main" style={{ padding: 0 }}>
        <Setup data={data} onDone={() => setSetupMode(null)} />
      </main>
    );
  if (setupMode)
    return (
      <main className="wizard-main" style={{ padding: 0 }}>
        <SetupWizard data={data} steps={setupMode === 'name' ? ['name'] : undefined} onDone={() => setSetupMode(null)} />
      </main>
    );
  if (coachOpen)
    return (
      <main className="wizard-main" style={{ padding: 0 }}>
        <Setup data={data} existing initialStep={coachStart} onDone={closeCoach} onExit={closeCoach} />
      </main>
    );

  if (checkInFor)
    return (
      <main className="wizard-main">
        <CheckIn data={data} weekStart={checkInFor.weekStart} kind={checkInFor.kind} onDone={() => setCheckInFor(null)} onExit={() => setCheckInFor(null)} />
      </main>
    );
  if (photosOpen)
    return (
      <main>
        <Photos data={data} onBack={() => setPhotosOpen(false)} />
      </main>
    );
  if (testKind)
    return (
      <main className="wizard-main">
        <FitnessTest data={data} kind={testKind} onDone={() => setTestKind(null)} onExit={() => setTestKind(null)} />
      </main>
    );
  if (todayOpen) {
    const day = todayLocal();
    const dp = dayPlan(data.program, data.programWeeks, data.sessions, data.fitnessTests, data.checkIns, day, data.coachProfile);
    if (dp)
      return (
        <main className="wizard-main">
          <Today
            data={data}
            view={todayView(dp)}
            notes={daily.notes}
            onDismissNotes={daily.dismiss}
            onTest={(k) => {
              setTodayOpen(false);
              setTestKind(k);
            }}
            onCheckIn={(weekStart, kind) => {
              setTodayOpen(false);
              setCheckInFor({ weekStart, kind });
            }}
            onWorkout={startPlanned}
            onShortYoga={() => {
              unlockAudio();
              data.setActive(buildYogaSession('short', newId(), new Date()));
              setTodayOpen(false);
              setTab('train');
            }}
            onHome={() => setTodayOpen(false)}
          />
        </main>
      );
  }
  let screen;
  let wizard = false;
  if (exKey) {
    screen = <ExerciseProgress data={data} exKey={exKey} onBack={() => setExKey(null)} backLabel={data.active && tab === 'train' && !hidden ? 'Back to workout' : 'Progress'} />;
  } else if (jumpProgressOpen) {
    screen = (
      <>
        <button className="link back" onClick={() => setJumpProgressOpen(false)}>
          ‹ Back to workout
        </button>
        <ProgressTab data={data} initial="jump" onExercise={setExKey} onSession={setOpenSession} />
      </>
    );
  } else if (awardsOpen && tab === 'plan' && !summary) {
    screen = <Awards data={data} onBack={() => setAwardsOpen(false)} />;
  } else if (openSession) {
    screen = <SessionDetail data={data} session={openSession} onBack={() => setOpenSession(null)} />;
  } else if (tab === 'train') {
    if (summary) screen = <Summary {...summary} weeklyGoal={data.settings.weeklyGoal} onDone={() => setSummary(null)} />;
    else if (data.active && !hidden && data.active.type === 'run') {
      wizard = true;
      const Screen = data.active.intervals ? IntervalRun : RunScreen;
      screen = <Screen data={data} session={data.active} onFinish={() => finishActive()} onDiscard={() => { cancelRestReminder(); data.setActive(null); setSetup(null); }} />;
    } else if (data.active && !hidden && data.active.mode === 'openplay' && data.active.openPlay) {
      wizard = true;
      screen = (
        <OpenPlay
          data={data}
          session={data.active}
          onFinish={finishActive}
          onHide={() => setHidden(true)}
          onDiscard={() => {
            data.setActive(null);
            setSetup(null);
          }}
        />
      );
    } else if (data.active && !hidden && data.active.mode === 'yoga' && data.active.yoga) {
      wizard = true;
      screen = <YogaPlayer data={data} session={data.active} onFinish={() => finishActive()} onLeave={() => setHidden(true)} />;
    } else if (data.active && !hidden) {
      wizard = true;
      screen = (
        <Wizard
          data={data}
          session={data.active}
          onFinish={() => finishActive()}
          onDiscard={() => {
            cancelRestReminder();
            data.setActive(null);
            setSetup(null);
          }}
          onHide={() => setHidden(true)}
          onProgress={(key) => (key === 'jump' ? setJumpProgressOpen(true) : setExKey(key))}
        />
      );
    } else if (setup === 'strength' && !data.active) screen = <StrengthSetup data={data} initialDayName={setupDay} onBack={() => setSetup(null)} />;
    else if (setup === 'jump' && !data.active) screen = <JumpSetup data={data} onBack={() => setSetup(null)} />;
    else if (setup === 'hoops' && !data.active) screen = <HoopsSetup data={data} startOpenPlay={setupTarget?.kind === 'hoops'} onBack={() => setSetup(null)} />;
    else if (setup === 'run' && !data.active)
      screen =
        setupTarget?.kind === 'run' && setupTarget.speed ? (
          <IntervalStart data={data} plan={setupTarget.intervals} onBack={() => setSetup(null)} />
        ) : (
          <RunSetup data={data} onBack={() => setSetup(null)} />
        );
    else if (setup === 'calisthenics' && !data.active) screen = <CalisthenicsSetup data={data} onBack={() => setSetup(null)} />;
    else if (setup === 'yoga' && !data.active) screen = <YogaSetup data={data} onBack={() => setSetup(null)} />;
    else screen = <HomeTrack
        data={data}
        onStartPlanned={startPlanned}
        onTest={setTestKind}
        onCheckIn={(weekStart, kind) => setCheckInFor({ weekStart, kind })}
        onSetup={(t, dayName) => {
          setSetupTarget(null);
          setSetupDay(dayName);
          setSetup(t);
        }}
        onSetupPlan={() => setCoachOpen(true)}
        onMyPlan={() => setTab('plan')}
        onResume={() => setHidden(false)}
        onFinish={() => finishActive()}
        onDiscard={() => {
          cancelRestReminder();
          data.setActive(null);
          setSetup(null);
          setHidden(false);
        }}
      />;
  } else if (tab === 'plan') {
    screen = historyOpen ? (
      <>
        <button className="link back" onClick={() => setHistoryOpen(false)}>
          ‹ Back
        </button>
        <ProgressTab data={data} onExercise={setExKey} onSession={setOpenSession} />
      </>
    ) : (
      <MyProgram
        data={data}
        onTest={setTestKind}
        onCheckIn={(weekStart, kind) => setCheckInFor({ weekStart, kind })}
        onPhotos={() => setPhotosOpen(true)}
        onEditAnswers={editAnswers}
        onNewProgram={newProgram}
        onHistory={() => setHistoryOpen(true)}
        onBadges={() => setAwardsOpen(true)}
      />
    );
  } else {
    screen = <SettingsScreen data={data} onCoach={() => setCoachOpen(true)} onMyProgram={() => setTab('plan')} onCheckIn={() => setCheckInFor({ weekStart: mondayOf(todayLocal()), kind: 'weekly' })} onPhotos={() => setPhotosOpen(true)} onSignOut={() => signOut().finally(onSignedOut)} onDeleted={onSignedOut} />;
  }

  return (
    <>
      <main className={wizard ? 'wizard-main' : ''}>{screen}</main>
      {!wizard && !exKey && !jumpProgressOpen && (
        <nav className="tabbar">
          {(
            [
              ['train', TodayTabIcon, 'Today'],
              ['plan', PlanTabIcon, 'My plan'],
              ['settings', SettingsTabIcon, 'Settings'],
            ] as const
          ).map(([id, Icon, label]) => (
            <button
              key={id}
              className={tab === id ? 'active' : ''}
              onClick={() => {
                setTab(id);
                setOpenSession(null);
                setAwardsOpen(false);
                setHistoryOpen(false);
                if (id === 'train') setSetup(null);
              }}
            >
              <span className="tab-icon"><Icon size={26} /></span>
              <span>{label}</span>
              {id === 'train' && data.active && (tab !== 'train' || hidden) && <span className="tab-dot" />}
              {id === 'settings' && data.sync.state === 'error' && <span className="tab-dot" style={{ background: 'var(--danger)' }} />}
            </button>
          ))}
        </nav>
      )}
    </>
  );
}
