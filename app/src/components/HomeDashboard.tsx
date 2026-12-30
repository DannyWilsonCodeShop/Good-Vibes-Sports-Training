import { useMemo } from 'react';
import { agoLabel, lastWorkout, nextBadge, nextBadgeText, weekSummary, type LastWorkout } from '../engine/dashboard';
import { dayStreak } from '../engine/awards';
import { needsWeighIn } from '../engine/body';
import { weekDays } from '../engine/upnext';
import { todayLocal } from '../format';
import type { AppData } from '../store';
import type { TrainingType } from '../engine/types';
import type { PlannedWorkout } from '../engine/coach/types';
import { TRAINING_ICON, TrainIcon } from './Icons';

const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export interface ActiveCardProps {
  title: string;
  progress: string;
  onResume: () => void;
  onFinish: () => void;
  onDiscard: () => void;
}

/** What the Program adds to Home (Requirement 5.6): today's plan card, a "Tomorrow" line and one notice. */
export interface PlanSlot {
  /** Today's workout when it is not done; replaces the Last workout card. */
  card: { type: TrainingType; name: string; line: string; item: PlannedWorkout } | null;
  /** "Tomorrow: Run", shown next to the label when today is done or a rest day. */
  tomorrow: string | null;
  /** Starts the planned session directly (Requirement 14). */
  onStart: (item: PlannedWorkout) => void;
  /** A due test or check-in, or what the daily adjusting changed. */
  notice: { text: string; action?: { label: string; run: () => void }; dismiss?: () => void } | null;
}

/** The three blocks under the wheel: Last workout (or the active workout), Your week, Next badge. */
export function HomeDashboard({
  data,
  active,
  onStartAgain,
  onOpenGoal,
  onWeigh,
  onCoach,
  plan,
}: {
  data: AppData;
  plan?: PlanSlot | null;
  onCoach?: () => void;
  active: ActiveCardProps | null;
  onStartAgain: (last: LastWorkout) => void;
  onOpenGoal: () => void;
  onWeigh: () => void;
}) {
  const { sessions, settings, heights, bodyWeights } = data;
  const now = new Date();
  const last = useMemo(() => lastWorkout(sessions, new Date()), [sessions]);
  const week = weekSummary(sessions, settings.weeklyGoal, now);
  const streak = dayStreak(sessions, now).current;
  const flags = weekDays(sessions, now);
  const todayIdx = (now.getDay() + 6) % 7;
  const badge = nextBadge(sessions, heights, bodyWeights, settings.unit, now, settings.weeklyGoal);
  const weighIn = !active && needsWeighIn(bodyWeights, todayLocal());
  const Icon = last ? TRAINING_ICON[last.type] : null;
  const notice = !active ? plan?.notice ?? null : null;
  const card = plan?.card ?? null;
  const CardIcon = card ? TRAINING_ICON[card.type] : null;
  return (
    <div className={`dash${weighIn || notice ? ' tight' : ''}${weighIn && notice ? ' tighter' : ''}`}>
      {notice && (
        <div className="card dash-notice" role="status">
          <span className="dash-notice-text">{notice.text}</span>
          {notice.action && (
            <button className="secondary dash-again" onClick={notice.action.run}>
              {notice.action.label}
            </button>
          )}
          {notice.dismiss && (
            <button className="link" onClick={notice.dismiss}>
              Dismiss
            </button>
          )}
        </div>
      )}
      {active ? (
        <div className="card accent up-card active-card" aria-label="Unfinished workout">
          <div className="up-text">
            <div className="caps accent-text">In progress</div>
            <div className="up-name">{active.title}</div>
            <div className="muted small">{active.progress}</div>
          </div>
          <div className="active-actions">
            <button className="primary" onClick={active.onResume}>
              Resume
            </button>
            <button className="secondary" onClick={active.onFinish}>
              Finish and save
            </button>
            <button className="link danger" onClick={active.onDiscard}>
              Discard
            </button>
          </div>
        </div>
      ) : onCoach && !data.program ? (
        <>
          <div className="caps dash-label">Your coach</div>
          <div className="card dash-last" aria-label="Meet your coach">
            <span className="dash-icon">
              <TrainIcon size={24} strokeWidth={1.8} />
            </span>
            <div className="dash-last-text">
              <div className="dash-last-title">Meet your coach</div>
              <div className="muted small dash-last-line">A plan built around your week</div>
            </div>
            <button className="secondary dash-again" onClick={onCoach}>
              Start
            </button>
          </div>
        </>
      ) : card && CardIcon ? (
        <>
          <div className="caps dash-label">Today's plan</div>
          <div className="card accent dash-last" aria-label="Today's plan">
            <span className="dash-icon">
              <CardIcon size={24} strokeWidth={1.8} />
            </span>
            <div className="dash-last-text">
              <div className="dash-last-title">{card.name}</div>
              <div className="muted small dash-last-line">{card.line}</div>
            </div>
            <button className="primary dash-start" onClick={() => plan?.onStart(card.item)}>
              Start
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="caps dash-label dash-label-row">
            <span>Last workout</span>
            {plan?.tomorrow && <span className="dash-next">{plan.tomorrow}</span>}
          </div>
          {last && Icon ? (
            <div className="card dash-last" aria-label="Last workout">
              <span className="dash-icon">
                <Icon size={24} strokeWidth={1.8} />
              </span>
              <div className="dash-last-text">
                <div className="dash-last-title">{last.title}</div>
                <div className="muted small dash-last-line">
                  {agoLabel(last.daysAgo)} · {last.minutes} min · {last.sizeLabel}
                </div>
              </div>
              <button className="secondary dash-again" onClick={() => onStartAgain(last)}>
                Start again
              </button>
            </div>
          ) : (
            <div className="muted small dash-first">Your first workout will show up here.</div>
          )}
        </>
      )}
      {weighIn && (
        <div className="card dash-weigh row">
          <span className="small">Weekly weigh-in</span>
          <button className="secondary" onClick={onWeigh}>
            Log weight
          </button>
        </div>
      )}
      <div className="caps dash-label">Your week</div>
      <div className="dash-tiles">
        <button className="card dash-tile" onClick={onOpenGoal} aria-label="Change weekly goal">
          <span className="dash-num">
            {week.workouts}/{week.goal}
          </span>
          <span className="dash-cap">{week.workouts === 1 && week.goal === 1 ? 'workout' : 'workouts'}</span>
        </button>
        <div className="card dash-tile">
          <span className="dash-num">{week.minutes}</span>
          <span className="dash-cap">{week.minutes === 1 ? 'minute' : 'minutes'}</span>
        </div>
        {streak > 0 && (
          <div className="card dash-tile gold">
            <span className="dash-num">{streak}</span>
            <span className="dash-cap">day streak</span>
          </div>
        )}
      </div>
      <div className="dash-days">
        {flags.map((on, i) => (
          <div key={i} className={`dash-day${i === todayIdx ? ' today' : ''}`}>
            <span className={`wd-dot ${on ? 'on' : i === todayIdx ? 'today' : ''}`} />
            <span>{DAY_LETTERS[i]}</span>
          </div>
        ))}
      </div>
      {badge && <div className="dash-badge">{nextBadgeText(badge)}</div>}
    </div>
  );
}
