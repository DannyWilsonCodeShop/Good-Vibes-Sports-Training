import { DEFAULT_PLANS, EXERCISES, EXERCISE_BY_ID, type DayId, type DayPlan } from '../data/exercises';
import type { AppData } from '../store';

export function PlanEditor({ data, dayId, onClose }: { data: AppData; dayId: DayId; onClose: () => void }) {
  const { plans, setPlans } = data;
  const plan = plans.find((p) => p.id === dayId)!;

  function save(next: DayPlan) {
    setPlans(plans.map((p) => (p.id === next.id ? next : p)));
  }
  function setIds(gi: number, ids: string[]) {
    save({ ...plan, groups: plan.groups.map((g, i) => (i === gi ? { ...g, exerciseIds: ids } : g)) });
  }
  function move(gi: number, idx: number, dir: -1 | 1) {
    const ids = [...plan.groups[gi].exerciseIds];
    const j = idx + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[idx], ids[j]] = [ids[j], ids[idx]];
    setIds(gi, ids);
  }

  return (
    <>
      <button className="link back" onClick={onClose}>
        ‹ Done
      </button>
      <div className="head">
        <h1>{plan.name}</h1>
        <p className="muted">Swap, add, remove or reorder exercises.</p>
      </div>
      {plan.groups.map((g, gi) => (
        <section key={g.name} className="card">
          <h2>{g.name}</h2>
          {g.exerciseIds.map((id, idx) => (
            <div key={id} className="plan-row">
              <span>{EXERCISE_BY_ID[id]?.name ?? id}</span>
              <span className="plan-actions">
                <button className="link muted" aria-label="Move up" onClick={() => move(gi, idx, -1)}>↑</button>
                <button className="link muted" aria-label="Move down" onClick={() => move(gi, idx, 1)}>↓</button>
                <button className="link danger" aria-label="Remove" onClick={() => setIds(gi, g.exerciseIds.filter((x) => x !== id))}>✕</button>
              </span>
            </div>
          ))}
          <select value="" onChange={(e) => e.target.value && setIds(gi, [...g.exerciseIds, e.target.value])} style={{ marginTop: 10 }}>
            <option value="">+ Add exercise</option>
            {EXERCISES.filter((e) => !g.exerciseIds.includes(e.id)).map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
        </section>
      ))}
      <button
        className="secondary"
        onClick={() => confirm(`Reset ${plan.name} to the default exercises?`) && save(DEFAULT_PLANS.find((p) => p.id === dayId)!)}
      >
        Reset to default
      </button>
    </>
  );
}
