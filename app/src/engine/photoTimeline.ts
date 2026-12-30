/** Pure helpers for the progress-photo timeline and compare views (Requirement 8.7, 8.8). */
import type { CheckInRecord, PhotoRecord } from './coach/types';

export type Angle = PhotoRecord['angle'];
export type CheckInKind = PhotoRecord['kind'];

export const ANGLES: Angle[] = ['front', 'side', 'back'];
export const ANGLE_LABEL: Record<Angle, string> = { front: 'Front', side: 'Side', back: 'Back' };
export const KIND_LABEL: Record<CheckInKind, string> = { start: 'Start', weekly: 'Weekly', end: 'End' };

export interface WeekGroup {
  weekStart: string;
  kind: CheckInKind;
  /** Front, side, back order, then by date. */
  photos: PhotoRecord[];
}

/** The label of a week: Start or End wins over Weekly if a week somehow holds mixed kinds. */
function weekKind(photos: PhotoRecord[]): CheckInKind {
  if (photos.some((p) => p.kind === 'start')) return 'start';
  if (photos.some((p) => p.kind === 'end')) return 'end';
  return 'weekly';
}

/** Photos grouped by week, newest week first. */
export function groupByWeek(photos: PhotoRecord[]): WeekGroup[] {
  const by = new Map<string, PhotoRecord[]>();
  for (const p of photos) by.set(p.weekStart, [...(by.get(p.weekStart) ?? []), p]);
  return [...by.entries()]
    .map(([weekStart, list]) => ({
      weekStart,
      kind: weekKind(list),
      photos: [...list].sort(
        (a, b) => ANGLES.indexOf(a.angle) - ANGLES.indexOf(b.angle) || a.date.localeCompare(b.date) || a.id.localeCompare(b.id),
      ),
    }))
    .sort((a, b) => b.weekStart.localeCompare(a.weekStart));
}

/** Weeks (oldest first) that have a photo of this angle. */
export function weeksWithAngle(photos: PhotoRecord[], angle: Angle): WeekGroup[] {
  return groupByWeek(photos)
    .map((g) => ({ ...g, photos: g.photos.filter((p) => p.angle === angle) }))
    .filter((g) => g.photos.length > 0)
    .reverse();
}

/** The photo of this angle to show for a week: the most recent one taken that week. */
export function photoFor(photos: PhotoRecord[], weekStart: string, angle: Angle): PhotoRecord | null {
  const list = photos.filter((p) => p.weekStart === weekStart && p.angle === angle).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  return list.length ? list[list.length - 1] : null;
}

/**
 * Default pair of weeks to compare for one angle: Start and End when both exist, else Start and the latest week,
 * else the first and the latest week. Null when no week has this angle; `b` is null when only one week has it.
 */
export function defaultComparePair(photos: PhotoRecord[], angle: Angle): { a: string; b: string | null } | null {
  const weeks = weeksWithAngle(photos, angle);
  if (!weeks.length) return null;
  const first = weeks.find((w) => w.kind === 'start') ?? weeks[0];
  const end = [...weeks].reverse().find((w) => w.kind === 'end' && w.weekStart !== first.weekStart);
  const latest = weeks[weeks.length - 1];
  const other = end ?? (latest.weekStart !== first.weekStart ? latest : null);
  return { a: first.weekStart, b: other ? other.weekStart : null };
}

/** The check-in record without a deleted photo's id. Other fields stay as they were. */
export function removePhotoFromCheckIn(checkIn: CheckInRecord, photoId: string): CheckInRecord {
  if (!checkIn.photoIds.includes(photoId)) return checkIn;
  return { ...checkIn, photoIds: checkIn.photoIds.filter((id) => id !== photoId) };
}

/** The check-in that lists this photo, if any. */
export function checkInOfPhoto(checkIns: CheckInRecord[], photoId: string): CheckInRecord | undefined {
  return checkIns.find((c) => c.photoIds.includes(photoId));
}
