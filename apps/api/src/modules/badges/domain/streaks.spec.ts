import { addDays, mondayOf } from '../../../common/time/local-date';
import { nutritionMonthStreak, overloadWeekStreak, type WeekMuscleResult } from './streaks';

/** Monday to Friday (5 on-target days) of the week starting `monday`. */
function weekdays(monday: string): string[] {
  return [0, 1, 2, 3, 4].map((i) => addDays(monday, i));
}

describe('mondayOf', () => {
  it('returns the Monday of the week', () => {
    expect(mondayOf('2026-12-02')).toBe('2026-11-30'); // Wednesday
    expect(mondayOf('2026-11-30')).toBe('2026-11-30'); // Monday
    expect(mondayOf('2026-12-06')).toBe('2026-11-30'); // Sunday
  });
});

describe('nutritionMonthStreak', () => {
  // Weeks starting in Nov 2026: Nov 2, 9, 16, 23, 30 (5 weeks → needs 4). Oct 2026: Oct 5, 12, 19, 26 (4 → needs 3).
  const octWeeks = ['2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26'];
  const novWeeks = ['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30'];

  it('counts a 4-week month with 3 counted weeks', () => {
    const onTarget = octWeeks.slice(0, 3).flatMap(weekdays);
    expect(nutritionMonthStreak(onTarget, '2026-11-15')).toBe(1);
  });

  it('needs 4 of 5 weeks in a 5-week month', () => {
    const three = novWeeks.slice(0, 3).flatMap(weekdays);
    const four = novWeeks.slice(0, 4).flatMap(weekdays);
    expect(nutritionMonthStreak(three, '2026-12-20')).toBe(0);
    expect(nutritionMonthStreak(four, '2026-12-20')).toBe(1);
  });

  it('a week with only 4 on-target days does not count', () => {
    const fourDaysEach = octWeeks.flatMap((w) => weekdays(w).slice(0, 4));
    expect(nutritionMonthStreak(fourDaysEach, '2026-11-15')).toBe(0);
  });

  it('chains consecutive months and stops at a missed one', () => {
    const onTarget = [...octWeeks, ...novWeeks].flatMap(weekdays);
    expect(nutritionMonthStreak(onTarget, '2026-12-20')).toBe(2);
    const withGap = [...octWeeks.flatMap(weekdays), ...novWeeks.slice(0, 2).flatMap(weekdays)];
    expect(nutritionMonthStreak(withGap, '2026-12-20')).toBe(0);
  });

  it("doesn't let the month in progress break the streak", () => {
    const onTarget = octWeeks.flatMap(weekdays);
    // Nov is still in progress on Nov 10 (and its last week runs to Dec 6).
    expect(nutritionMonthStreak(onTarget, '2026-11-10')).toBe(1);
    expect(nutritionMonthStreak(onTarget, '2026-12-03')).toBe(1);
    // Once Nov's last week has ended without qualifying, the streak is broken.
    expect(nutritionMonthStreak(onTarget, '2026-12-07')).toBe(0);
  });

  it('counts the month in progress once it already qualifies', () => {
    const onTarget = [...octWeeks, ...novWeeks.slice(0, 4)].flatMap(weekdays);
    expect(nutritionMonthStreak(onTarget, '2026-11-28')).toBe(2);
  });
});

describe('overloadWeekStreak', () => {
  const improved = (weekStart: string, muscleGroup = 'chest'): WeekMuscleResult => ({ weekStart, muscleGroup, improved: true, comparable: true });
  const flat = (weekStart: string, muscleGroup = 'chest'): WeekMuscleResult => ({ weekStart, muscleGroup, improved: false, comparable: true });
  const baseline = (weekStart: string, muscleGroup = 'chest'): WeekMuscleResult => ({ weekStart, muscleGroup, improved: false, comparable: false });
  const today = '2026-12-02'; // week of Nov 30

  it('counts consecutive weeks where every trained muscle group improved', () => {
    const results = [improved('2026-11-16'), improved('2026-11-23'), improved('2026-11-23', 'lats')];
    expect(overloadWeekStreak(results, [], today)).toBe(2);
  });

  it('a week where one muscle group did not improve breaks the streak', () => {
    const results = [improved('2026-11-16'), improved('2026-11-23'), flat('2026-11-23', 'lats')];
    expect(overloadWeekStreak(results, [], today)).toBe(0);
  });

  it('a week with no strength training breaks the streak', () => {
    expect(overloadWeekStreak([improved('2026-11-09'), improved('2026-11-23')], [], today)).toBe(1);
  });

  it('the current week counts once it qualifies and never breaks the streak', () => {
    expect(overloadWeekStreak([improved('2026-11-23'), improved('2026-11-30')], [], today)).toBe(2);
    expect(overloadWeekStreak([improved('2026-11-23'), flat('2026-11-30')], [], today)).toBe(1);
  });

  it('a deload week pauses the streak', () => {
    const results = [improved('2026-11-09'), flat('2026-11-16'), improved('2026-11-23')];
    expect(overloadWeekStreak(results, ['2026-11-16'], today)).toBe(2);
  });

  it('a week of only new exercises pauses the streak; new groups alongside improved ones are skipped', () => {
    expect(overloadWeekStreak([improved('2026-11-09'), baseline('2026-11-16'), improved('2026-11-23')], [], today)).toBe(2);
    expect(overloadWeekStreak([improved('2026-11-23'), baseline('2026-11-23', 'lats')], [], today)).toBe(1);
  });
});
