import { RenewalDueRange } from '../../../common/enums';
import { dueWindows } from './renewals-due';

const TODAY = '2026-12-22';

describe('dueWindows', () => {
  it('covers the next 14 days and the last 30 by default', () => {
    expect(dueWindows(RenewalDueRange.ALL, TODAY)).toEqual({
      expiring: { from: '2026-12-22', to: '2027-01-04' },
      expired: { from: '2026-11-22', to: '2026-12-21' },
    });
  });

  it('matches the dashboard count for the next 7 days, today included', () => {
    expect(dueWindows(RenewalDueRange.NEXT_7_DAYS, TODAY)).toEqual({ expiring: { from: '2026-12-22', to: '2026-12-28' } });
  });

  it('has only the coming window for the next 14 days', () => {
    expect(dueWindows(RenewalDueRange.NEXT_14_DAYS, TODAY)).toEqual({ expiring: { from: '2026-12-22', to: '2027-01-04' } });
  });

  it('has only the past window for expired, ending yesterday', () => {
    expect(dueWindows(RenewalDueRange.EXPIRED, TODAY)).toEqual({ expired: { from: '2026-11-22', to: '2026-12-21' } });
  });
});
