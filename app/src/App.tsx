import { useCallback, useEffect, useState } from 'react';
import { currentUser, signOut, type User } from './aws/auth';
import { App as CapApp } from '@capacitor/app';
import { loadConfig } from './aws/config';
import { handleSpotifyCallback } from './music/spotify';
import type { Session, TrainingType } from './engine/types';
import { finish } from './engine/wizard';
import { elapsedSec, simplify } from './engine/run';
import { RunScreen } from './run/RunScreen';
import { RunSetup } from './run/RunSetup';
import { AuthScreen } from './screens/AuthScreen';
import { CalisthenicsSetup } from './screens/CalisthenicsSetup';
import { HoopsSetup } from './screens/HoopsSetup';
import { YogaSetup } from './screens/YogaSetup';
import { YogaPlayer } from './screens/YogaPlayer';
import { finishYogaSession } from './engine/yoga';
import { JumpSetup } from './screens/JumpSetup';
import { ExerciseProgress, ProgressTab, SessionDetail } from './screens/Progress';
import { SettingsScreen } from './screens/Settings';
import { SetupWizard } from './screens/SetupWizard';
import { StrengthSetup } from './screens/StrengthSetup';
import { OpenPlay } from './screens/OpenPlay';
import { finishOpenPlaySession } from './engine/openplay';
import { Summary } from './screens/Summary';
import { TrainHome } from './screens/TrainHome';
import { Wizard } from './screens/Wizard';
import { beep, setVoice, speak } from './coach/audio';
import { badgeLine, finishGreeting } from './coach/greeting';
import { weeklyStats } from './engine/weekly';
import { BADGES, earnedBadges, newBadges } from './engine/awards';
import { Awards } from './screens/Awards';
import { saveToHealth } from './health';
import { cancelRestReminder } from './native';
import { useAppData } from './store';
import { ProgressIcon, SettingsIcon, TrainIcon } from './components/Icons';

type Tab = 'train' | 'progress' | 'settings';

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
  const [hidden, setHidden] = useState(false);
  const [summary, setSummary] = useState<{ session: Session; before: Session[]; newBadgeIds: string[] } | null>(null);
  const [awardsOpen, setAwardsOpen] = useState(false);
  const [exKey, setExKey] = useState<string | null>(null);
  const [jumpProgressOpen, setJumpProgressOpen] = useState(false);
  const [openSession, setOpenSession] = useState<Session | null>(null);

  // Setup wizard mode, decided once settings have loaded: the full wizard for new users, only the name
  // step for existing users without a first name, none otherwise. Locked while the wizard is open.
  const [setupMode, setSetupMode] = useState<'full' | 'name' | null | undefined>(undefined);
  const { settings: st, loaded, sessions, heights, bodyWeights, hasSavedSettings, firstName } = data;
  useEffect(() => {
    if (!loaded) return;
    if (setupMode === undefined) {
      if (st.setupDone) setSetupMode(null);
      else if (st.setupDone === false || st.setupStep) setSetupMode('full'); // "Run setup again" or resuming
      else if (sessions.length || heights.length || bodyWeights.length || hasSavedSettings) setSetupMode(firstName ? null : 'name');
      else setSetupMode('full');
    } else if (setupMode === null && st.setupDone === false) setSetupMode('full');
  }, [loaded, setupMode, st.setupDone, st.setupStep, sessions.length, heights.length, bodyWeights.length, hasSavedSettings, firstName]);

  useEffect(() => {
    setVoice(data.settings.voiceURI);
  }, [data.settings.voiceURI]);

  useEffect(() => {
    // Braces matter: newer browsers return a Promise from scrollTo, which React rejects as a cleanup.
    window.scrollTo(0, 0);
  }, [tab, setup, summary, exKey, openSession, awardsOpen, hidden, data.active?.id]);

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
    const titles = gained.map((id) => BADGES.find((x) => x.id === id)?.title).filter((x): x is string => !!x);
    if (data.settings.voice) speak([finishGreeting(data.firstName, week.count, week.goal), badgeLine(titles)].filter(Boolean).join(' '));
    if (data.settings.appleHealth) saveToHealth(done);
    setSummary({ session: done, before: data.sessions, newBadgeIds: gained });
    data.saveSession(done);
    data.setActive(null);
    setSetup(null);
    setHidden(false);
  }

  if (!loaded || setupMode === undefined) return null;
  if (setupMode)
    return (
      <main className="wizard-main" style={{ padding: 0 }}>
        <SetupWizard data={data} steps={setupMode === 'name' ? ['name'] : undefined} onDone={() => setSetupMode(null)} />
      </main>
    );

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
  } else if (awardsOpen && tab === 'train' && !summary) {
    screen = <Awards data={data} onBack={() => setAwardsOpen(false)} />;
  } else if (openSession) {
    screen = <SessionDetail data={data} session={openSession} onBack={() => setOpenSession(null)} />;
  } else if (tab === 'train') {
    if (summary) screen = <Summary {...summary} weeklyGoal={data.settings.weeklyGoal} onDone={() => setSummary(null)} />;
    else if (data.active && !hidden && data.active.type === 'run') {
      wizard = true;
      screen = <RunScreen data={data} session={data.active} onFinish={() => finishActive()} onDiscard={() => { cancelRestReminder(); data.setActive(null); setSetup(null); }} />;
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
    else if (setup === 'hoops' && !data.active) screen = <HoopsSetup data={data} onBack={() => setSetup(null)} />;
    else if (setup === 'run' && !data.active) screen = <RunSetup data={data} onBack={() => setSetup(null)} />;
    else if (setup === 'calisthenics' && !data.active) screen = <CalisthenicsSetup data={data} onBack={() => setSetup(null)} />;
    else if (setup === 'yoga' && !data.active) screen = <YogaSetup data={data} onBack={() => setSetup(null)} />;
    else screen = <TrainHome
        data={data}
        onAwards={() => setAwardsOpen(true)}
        onSetup={(t, dayName) => {
          setSetupDay(dayName);
          setSetup(t);
        }}
        onResume={() => setHidden(false)}
        onFinish={() => finishActive()}
        onDiscard={() => {
          cancelRestReminder();
          data.setActive(null);
          setSetup(null);
          setHidden(false);
        }}
      />;
  } else if (tab === 'progress') {
    screen = <ProgressTab data={data} onExercise={setExKey} onSession={setOpenSession} />;
  } else {
    screen = <SettingsScreen data={data} onSignOut={() => signOut().finally(onSignedOut)} onDeleted={onSignedOut} />;
  }

  return (
    <>
      <main className={wizard ? 'wizard-main' : ''}>{screen}</main>
      {!wizard && !exKey && !jumpProgressOpen && (
        <nav className="tabbar">
          {(
            [
              ['train', TrainIcon, 'Train'],
              ['progress', ProgressIcon, 'Progress'],
              ['settings', SettingsIcon, 'Settings'],
            ] as const
          ).map(([id, Icon, label]) => (
            <button
              key={id}
              className={tab === id ? 'active' : ''}
              onClick={() => {
                setTab(id);
                setOpenSession(null);
                setAwardsOpen(false);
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
