import { useMemo } from 'react';
import { agoLabel, lastWorkout, nextBadge, nextBadgeText, weekSummary, type LastWorkout } from '../engine/dashboard';
import { dayStreak } from '../engine/awards';
import { needsWeighIn } from '../engine/body';
import { weekDays } from '../engine/upnext';
import { todayLocal } from '../format';
import type { AppData } from '../store';
import { TRAINING_ICON } from './Icons';

const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export interface ActiveCardProps {
  title: string;
  progress: string;
  onResume: () => void;
  onFinish: () => void;
  onDiscard: () => void;
}

/** The three blocks under the wheel: Last workout (or the active workout), Your week, Next badge. */
export function HomeDashboard({
  data,
  active,
  onStartAgain,
  onOpenGoal,
  onWeigh,
}: {
  data: AppData;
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
  return (
    <div className={`dash${weighIn ? ' tight' : ''}`}>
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
      ) : (
        <>
          <div className="caps dash-label">Last workout</div>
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
