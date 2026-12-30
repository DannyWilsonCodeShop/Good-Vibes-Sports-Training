import { useCallback, useEffect, useRef, useState } from 'react';
import { explainWithAI } from './aws/coach';
import { weekFor } from './engine/coach/adapt';
import { dailyPass } from './engine/coach/today';
import { explainWeekTemplate, weekFacts } from './engine/coach/templates';
import { todayLocal } from './format';
import type { AppData } from './store';

/**
 * The daily Program upkeep (Requirements 5.7, 6.1): once data has loaded, and again each new day and after a session
 * finishes, mark what was done and re-plan missed items. `ready` turns true once the first pass has run, so screens
 * that show today's plan do not flash the old plan. Also asks for the week's explanation the first time a week is open.
 */
export function useProgramDaily(data: AppData): { ready: boolean; notes: string[]; dismiss: () => void } {
  const { loaded, program, coachProfile, programWeeks, sessions, fitnessTests, checkIns } = data;
  const [ready, setReady] = useState(false);
  const [notes, setNotes] = useState<string[]>([]);
  const ref = useRef(data);
  ref.current = data;
  const ran = useRef('');
  const asked = useRef(new Set<string>());

  const today = todayLocal();
  const finished = sessions.reduce((n, s) => n + (s.finishedAt ? 1 : 0), 0);
  const key = `${today}|${finished}|${program?.id ?? ''}|${program?.status ?? ''}|${coachProfile?.updatedAt ?? ''}`;

  useEffect(() => {
    if (!loaded || ran.current === key) return;
    ran.current = key;
    if (program && program.status === 'active' && coachProfile) {
      const r = dailyPass(program, programWeeks, coachProfile, sessions, fitnessTests, checkIns, today);
      if (r.changed.length) data.saveProgramWeeks(r.changed);
      if (r.changes.length) setNotes((n) => [...n, ...r.changes]);
    }
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, key]);

  // A new Program week: ask for its explanation without blocking anything, and store the answer on the week.
  useEffect(() => {
    if (!ready || !program || program.status !== 'active' || !coachProfile) return;
    const w = weekFor(
      programWeeks.filter((x) => x.programId === program.id),
      today,
    );
    if (!w || w.n === 0 || w.explanation) return;
    const k = `${w.programId}#${w.n}`;
    if (asked.current.has(k)) return;
    asked.current.add(k);
    explainWithAI('week', weekFacts(w, coachProfile), explainWeekTemplate(w, coachProfile)).then((r) => {
      const latest = ref.current.programWeeks.find((x) => x.programId === w.programId && x.n === w.n);
      if (latest && !latest.explanation) ref.current.saveProgramWeeks([{ ...latest, explanation: r.text }]);
    });
  }, [ready, program, coachProfile, programWeeks, today]);

  const dismiss = useCallback(() => setNotes([]), []);
  return { ready, notes, dismiss };
}
