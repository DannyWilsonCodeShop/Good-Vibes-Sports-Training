import { BRAND_NAME } from '../brand';
import { useMemo } from 'react';
import { greeting } from '../coach/greeting';
import { CheckInIcon, TRAINING_ICON, TestIcon, YogaIcon, type Icon as IconType } from '../components/Icons';
import { caliPlanLabel, type CaliPlan } from '../engine/coach/caliPlan';
import { itemName, PHASE_LABEL } from '../engine/coach/myProgram';
import { PHYSICAL_FITNESS_TEST, TEST_KIND_LABEL } from '../engine/coach/fitnessTestLabels';
import { explainWeekTemplate } from '../engine/coach/templates';
import type { TodayView } from '../engine/coach/today';
import type { CheckInRecord, PlannedWorkout } from '../engine/coach/types';
import type { TestKind } from '../engine/coach/fitnessTest';
import { fmtDayShort } from '../format';
import type { AppData } from '../store';
import { nextDay } from './StrengthSetup';

/** The detail line under a planned workout's name: minutes, and the plan day for Strength. */
export function workoutLine(data: AppData, item: PlannedWorkout, cali?: CaliPlan): string {
  const base = cali ? `${caliPlanLabel(cali)} · ${item.minutes} min` : `${item.minutes} min`;
  return item.type === 'strength' && data.plans.length ? `${base} · ${nextDay(data.plans, data.sessions).name}` : base;
}

/**
 * Shown once per day on app open when a Program is active (Requirement 5): the first thing to do today.
 * Priority: a due fitness test, a due check-in, today's workout, else a rest day.
 */
export function Today({
  data,
  view,
  notes,
  onDismissNotes,
  onTest,
  onCheckIn,
  onWorkout,
  onShortYoga,
  onHome,
}: {
  data: AppData;
  view: TodayView;
  notes: string[];
  onDismissNotes: () => void;
  onTest: (kind: TestKind) => void;
  onCheckIn: (weekStart: string, kind: CheckInRecord['kind']) => void;
  onWorkout: (item: PlannedWorkout) => void;
  onShortYoga: () => void;
  onHome: () => void;
}) {
  const { program, coachProfile } = data;
  const week = view.plan.week ?? (view.kind === 'test' ? view.test.week : null);
  const hello = greeting(data.firstName, new Date());
  const weekLine = week && program ? (week.n === 0 ? `Pre-test · Physical Fitness Test · ${PHASE_LABEL[week.phase]}` : `Week ${week.n} · ${PHASE_LABEL[week.phase]}`) : '';
  const note = useMemo(() => (week ? week.explanation ?? (coachProfile ? explainWeekTemplate(week, coachProfile) : '') : ''), [week, coachProfile]);

  let Icon: IconType = YogaIcon;
  let label = '';
  let title = '';
  let sub = '';
  let start: { text: string; run: () => void } | null = null;
  if (view.kind === 'test') {
    Icon = TestIcon;
    label = `${PHYSICAL_FITNESS_TEST} today`;
    title = TEST_KIND_LABEL[view.test.kind];
    sub = view.test.late ? `Scheduled ${fmtDayShort(view.test.date)}` : 'Push-ups, sit-ups and a 2-mile run';
    start = { text: `Start ${PHYSICAL_FITNESS_TEST}`, run: () => onTest(view.test.kind) };
  } else if (view.kind === 'checkin') {
    Icon = CheckInIcon;
    label = 'Weekly check-in';
    title = view.checkIn.kind === 'start' ? 'Start check-in' : view.checkIn.kind === 'end' ? 'End check-in' : 'Check-in';
    sub = 'Weigh-in and optional photos';
    const c = view.checkIn;
    start = { text: 'Start check-in', run: () => onCheckIn(c.weekStart, c.kind) };
  } else if (view.kind === 'workout') {
    const item = view.item;
    const t = item.type;
    Icon = t ? TRAINING_ICON[t] : YogaIcon;
    label = "Today's workout";
    title = itemName(view.item);
    sub = workoutLine(data, view.item, view.plan.cali);
    start = t ? { text: 'Start', run: () => onWorkout(item) } : null;
  } else {
    label = 'Rest day';
    title = 'Rest day';
    sub = 'Nothing planned. Take it easy.';
  }

  return (
    <div className="today" aria-label="Today">
      <div className="today-hello gold-text">{hello}</div>
      {weekLine && <div className="caps today-week">{weekLine}</div>}
      {notes.length > 0 && (
        <div className="today-notice" role="status">
          <span className="today-notice-text">{notes.slice(0, 2).join(' ')}</span>
          <button className="link" onClick={onDismissNotes}>
            Dismiss
          </button>
        </div>
      )}
      <div className="card accent today-card" aria-label={label}>
        <div className="caps accent-text">{label}</div>
        <div className="today-row">
          <span className="today-icon">
            <Icon size={34} strokeWidth={1.8} />
          </span>
          <div className="today-text">
            <div className="today-title">{title}</div>
            <div className="muted small">{sub}</div>
          </div>
        </div>
        {start && (
          <button className="primary" onClick={start.run}>
            {start.text}
          </button>
        )}
        {view.kind === 'rest' && (
          <button className="secondary" onClick={onShortYoga}>
            Short yoga flow
          </button>
        )}
      </div>
      {view.kind === 'test' && view.plan.workout && (
        <div className="muted small today-then">Then: {itemName(view.plan.workout)}, {view.plan.workout.minutes} min</div>
      )}
      {note && (
        <div className="today-note" aria-label="This week">
          <div className="caps">This week</div>
          <p className="small">{note}</p>
        </div>
      )}
      <div className="today-actions">
        {view.kind === 'workout' || view.kind === 'test' || view.kind === 'checkin' ? (
          <button className="secondary" onClick={onHome}>
            Not today
          </button>
        ) : null}
        <button className="link" onClick={onHome}>
          {view.kind === 'rest' ? 'Go to Home' : 'Choose something else'}
        </button>
      </div>
      <p className="muted tiny today-foot">{BRAND_NAME} is a tracking tool and doesn't give medical advice.</p>
    </div>
  );
}
