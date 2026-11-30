import { OverloadKind, OverloadResult } from '../../../common/enums';

/**
 * Progressive overload: did the member beat the previous session of the same exercise?
 *
 * - Timed exercise (any set has a duration): total seconds went up.
 * - Weighted exercise (any set, now or last time, has a weight): the heaviest weight went up with at least as
 *   many reps at that weight, or total volume (weight × reps) went up.
 * - Bodyweight exercise: total reps went up.
 * - No previous session, or last time used the other measure (timed vs reps): BASELINE, since there's nothing
 *   like-for-like to compare.
 *
 * This is the source of truth. The mobile app mirrors it to celebrate during a workout without a network round
 * trip; both run the cases in progressive-overload.cases.json, so keep the two in step when this changes.
 */

export interface ComparableSet {
  reps: number | null;
  durationSeconds: number | null;
  weightKg: number | null;
}

export interface OverloadComparison {
  result: OverloadResult;
  /** What improved; for NOT_IMPROVED, the measure that was compared (VOLUME, REPS or DURATION). Null for BASELINE. */
  kind: OverloadKind | null;
  /** Values in the kind's unit (kg, reps or seconds). Null for BASELINE. */
  previousValue: number | null;
  currentValue: number | null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const sum = (values: number[]) => round2(values.reduce((a, b) => a + b, 0));

function totalSeconds(sets: ComparableSet[]) {
  return sum(sets.map((s) => s.durationSeconds ?? 0));
}

function totalReps(sets: ComparableSet[]) {
  return sum(sets.map((s) => s.reps ?? 0));
}

function volumeKg(sets: ComparableSet[]) {
  return sum(sets.map((s) => (s.reps ?? 0) * (s.weightKg ?? 0)));
}

/** The heaviest weight lifted for reps, and the most reps done at that weight. */
function topSet(sets: ComparableSet[]): { weightKg: number; reps: number } {
  let top = { weightKg: 0, reps: 0 };
  for (const s of sets) {
    const weightKg = s.weightKg ?? 0;
    const reps = s.reps ?? 0;
    if (reps === 0) continue;
    if (weightKg > top.weightKg || (weightKg === top.weightKg && reps > top.reps)) top = { weightKg, reps };
  }
  return top;
}

function compared(kind: OverloadKind, previousValue: number, currentValue: number, improved: boolean): OverloadComparison {
  return {
    result: improved ? OverloadResult.IMPROVED : OverloadResult.NOT_IMPROVED,
    kind,
    previousValue,
    currentValue,
  };
}

export function compareWithLastTime(current: ComparableSet[], previous: ComparableSet[] | null): OverloadComparison {
  if (!previous || previous.length === 0) {
    return { result: OverloadResult.BASELINE, kind: null, previousValue: null, currentValue: null };
  }

  const timed = current.some((s) => s.durationSeconds !== null);
  if (timed !== previous.some((s) => s.durationSeconds !== null)) {
    return { result: OverloadResult.BASELINE, kind: null, previousValue: null, currentValue: null };
  }

  if (timed) {
    const before = totalSeconds(previous);
    const now = totalSeconds(current);
    return compared(OverloadKind.DURATION, before, now, now > before);
  }

  const weighted = [...current, ...previous].some((s) => (s.weightKg ?? 0) > 0);
  if (!weighted) {
    const before = totalReps(previous);
    const now = totalReps(current);
    return compared(OverloadKind.REPS, before, now, now > before);
  }

  const topBefore = topSet(previous);
  const topNow = topSet(current);
  if (topNow.weightKg > topBefore.weightKg && topNow.reps >= topBefore.reps) {
    return compared(OverloadKind.WEIGHT, topBefore.weightKg, topNow.weightKg, true);
  }
  const before = volumeKg(previous);
  const now = volumeKg(current);
  return compared(OverloadKind.VOLUME, before, now, now > before);
}
