import { BODY_LIMITS } from '../constants/body-limits';
import { formatWeight, kgToLb, type WeightUnit } from './units';

const CM_PER_INCH = 2.54;
const INCHES_PER_FOOT = 12;

/** A kg limit in the member's unit, rounded inward so the shown range is always accepted. */
export function weightLimitLabel(kg: number, unit: WeightUnit, round: 'up' | 'down'): string {
  if (unit === 'kg') return formatWeight(kg, unit);
  const tenths = kgToLb(kg) * 10;
  return String((round === 'up' ? Math.ceil(tenths) : Math.floor(tenths)) / 10);
}

/** "30 and 300 kg", or the same range in lb. */
export function weightRangeLabel(unit: WeightUnit): string {
  const [minKg, maxKg] = BODY_LIMITS.weightKg;
  return `${weightLimitLabel(minKg, unit, 'up')} and ${weightLimitLabel(maxKg, unit, 'down')} ${unit}`;
}

/** "120 and 230 cm", or whole feet and inches inside the same range. */
export function heightRangeLabel(imperial: boolean): string {
  const [minCm, maxCm] = BODY_LIMITS.heightCm;
  if (!imperial) return `${minCm} and ${maxCm} cm`;
  const feetInches = (inches: number) => `${Math.floor(inches / INCHES_PER_FOOT)} ft ${inches % INCHES_PER_FOOT} in`;
  return `${feetInches(Math.ceil(minCm / CM_PER_INCH))} and ${feetInches(Math.floor(maxCm / CM_PER_INCH))}`;
}

export function ageRangeLabel(): string {
  const [min, max] = BODY_LIMITS.age;
  return `${min} and ${max}`;
}

const inRange = (value: number, [min, max]: readonly [number, number]) => value >= min && value <= max;

/** "Enter a weight between 30 and 300 kg." when `kg` is outside the API's limits, else null. */
export function weightRangeError(kg: number | null, unit: WeightUnit, what = 'a weight'): string | null {
  return kg !== null && !inRange(kg, BODY_LIMITS.weightKg) ? `Enter ${what} between ${weightRangeLabel(unit)}.` : null;
}

export function heightRangeError(cm: number | null, imperial: boolean): string | null {
  return cm !== null && !inRange(cm, BODY_LIMITS.heightCm) ? `Enter a height between ${heightRangeLabel(imperial)}.` : null;
}

export function ageRangeError(age: number | null): string | null {
  return age !== null && !inRange(age, BODY_LIMITS.age) ? `Enter an age between ${ageRangeLabel()}.` : null;
}
