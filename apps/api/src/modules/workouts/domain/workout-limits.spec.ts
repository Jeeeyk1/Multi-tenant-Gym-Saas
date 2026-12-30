import { workoutTimeProblem } from './workout-limits';

describe('workoutTimeProblem', () => {
  const now = new Date('2026-12-28T12:00:00Z');
  const at = (iso: string) => new Date(iso);

  it('accepts a workout that just ended, or one saved within 30 days', () => {
    expect(workoutTimeProblem(at('2026-12-28T11:00:00Z'), at('2026-12-28T11:59:00Z'), now)).toBeNull();
    expect(workoutTimeProblem(at('2026-11-28T12:30:00Z'), at('2026-11-28T13:30:00Z'), now)).toBeNull();
  });

  it('allows a phone clock a few minutes ahead', () => {
    expect(workoutTimeProblem(at('2026-12-28T11:00:00Z'), at('2026-12-28T12:04:00Z'), now)).toBeNull();
  });

  it('refuses a workout that ends in the future', () => {
    expect(workoutTimeProblem(at('2026-12-28T11:00:00Z'), at('2026-12-28T12:10:00Z'), now)).toBe('WORKOUT_IN_FUTURE');
  });

  it('refuses a workout that started more than 30 days ago', () => {
    expect(workoutTimeProblem(at('2026-11-28T11:00:00Z'), at('2026-11-28T12:00:00Z'), now)).toBe('WORKOUT_TOO_OLD');
  });
});
