import { OverloadKind, OverloadResult } from '../constants/enums';

/**
 * Mirror of the API's progressive-overload rule (apps/api/src/modules/workouts/domain/progressive-overload.ts),
 * used only for the celebration during a workout, without a network round trip. The result the API stores when the
 * session is saved is authoritative; the summary and history show that one.
 *
 * Keep this in step with the API: the shared progressive-overload.cases.json runs against both. Pure TypeScript
 * with no React Native or app imports beyond the enums, so it runs from Node.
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

const BASELINE: OverloadComparison = { result: OverloadResult.BASELINE, kind: null, previousValue: null, currentValue: null };

export function compareWithLastTime(current: ComparableSet[], previous: ComparableSet[] | null): OverloadComparison {
  if (!previous || previous.length === 0) return { ...BASELINE };

  const timed = current.some((s) => s.durationSeconds !== null);
  if (timed !== previous.some((s) => s.durationSeconds !== null)) return { ...BASELINE };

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
