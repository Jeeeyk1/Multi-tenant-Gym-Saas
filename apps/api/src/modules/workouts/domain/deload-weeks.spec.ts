import { mondayOf } from '../../../common/time/local-date';
import { deloadAllowed } from './deload-weeks';

describe('deload weeks', () => {
  it('finds the Monday of a week', () => {
    expect(mondayOf('2026-12-06')).toBe('2026-11-30');
    expect(mondayOf('2026-11-30')).toBe('2026-11-30');
  });

  it('allows one deload in any 4 weeks', () => {
    expect(deloadAllowed('2026-11-30', [])).toBe(true);
    expect(deloadAllowed('2026-11-30', ['2026-11-02'])).toBe(true); // 4 weeks apart
    expect(deloadAllowed('2026-11-30', ['2026-11-09'])).toBe(false); // 3 weeks apart
    expect(deloadAllowed('2026-11-23', ['2026-12-14'])).toBe(false); // 3 weeks ahead
    expect(deloadAllowed('2026-11-30', ['2026-11-30'])).toBe(true); // the same week again
  });
});
