import { daysBefore, FOOD_LOG_EDIT_WINDOW_DAYS, isEditableFoodLogDate } from './food-log-window';

describe('food log edit window', () => {
  it('counts calendar days across month and year ends', () => {
    expect(daysBefore('2026-12-01', '2026-11-30')).toBe(1);
    expect(daysBefore('2027-01-01', '2026-12-31')).toBe(1);
    expect(daysBefore('2026-03-30', '2026-03-28')).toBe(2); // across a DST change in many zones
  });

  it('allows today and the 30 days before it, not the future or older days', () => {
    expect(isEditableFoodLogDate('2026-12-01', '2026-12-01')).toBe(true);
    expect(isEditableFoodLogDate('2026-12-01', '2026-11-01')).toBe(true);
    expect(FOOD_LOG_EDIT_WINDOW_DAYS).toBe(30);
    expect(isEditableFoodLogDate('2026-12-01', '2026-10-31')).toBe(false);
    expect(isEditableFoodLogDate('2026-12-01', '2026-12-02')).toBe(false);
  });
});
