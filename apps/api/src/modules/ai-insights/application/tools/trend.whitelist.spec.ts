import { validateTrendQuery as validateTrend } from './trend.whitelist';

const TZ = 'Asia/Manila';
const validateTrendQuery = (raw: Record<string, unknown>, now?: Date) => validateTrend(raw, TZ, now);

describe('validateTrendQuery', () => {
  it('rejects an entity not in the whitelist', () => {
    expect(() => validateTrendQuery({ entity: 'invoices', granularity: 'day' })).toThrow(/Unknown entity/);
  });

  it('rejects an unknown granularity', () => {
    expect(() => validateTrendQuery({ entity: 'checkins', granularity: 'hour' })).toThrow(/Unknown granularity/);
  });

  it('rejects amount field on non-renewals entities', () => {
    expect(() => validateTrendQuery({ entity: 'checkins', granularity: 'day', field: 'amount' })).toThrow(
      /only available on the "renewals"/,
    );
    expect(() => validateTrendQuery({ entity: 'members', granularity: 'month', field: 'amount' })).toThrow(
      /only available on the "renewals"/,
    );
  });

  it('rejects an unknown field', () => {
    expect(() => validateTrendQuery({ entity: 'renewals', granularity: 'week', field: 'secret_col' })).toThrow(
      /Only "amount" is supported/,
    );
  });

  it('builds a valid checkins-by-day query with default range', () => {
    const query = validateTrendQuery({ entity: 'checkins', granularity: 'day' });
    expect(query.entity).toBe('checkins');
    expect(query.granularity).toBe('day');
    expect(query.field).toBeUndefined();
    expect(query.from).toBeInstanceOf(Date);
    expect(query.to).toBeInstanceOf(Date);
    expect(query.to.getTime() - query.from.getTime()).toBeGreaterThan(0);
  });

  it('builds a revenue-by-month query with explicit date_range', () => {
    const query = validateTrendQuery({
      entity: 'renewals',
      granularity: 'month',
      field: 'amount',
      date_range: { from: '2026-01-01', to: '2026-06-30' },
    });
    expect(query.field).toBe('amount');
    // The gym's whole days: Manila midnight of 1 Jan to the last moment of 30 Jun.
    expect(query.from.toISOString()).toBe('2025-12-31T16:00:00.000Z');
    expect(query.to.toISOString()).toBe('2026-06-30T15:59:59.999Z');
    expect(query.timeZone).toBe(TZ);
  });

  it('applies last_n_days date range', () => {
    const query = validateTrendQuery({ entity: 'members', granularity: 'week', date_range: { last_n_days: 7 } });
    const diff = query.to.getTime() - query.from.getTime();
    const days = diff / (1000 * 60 * 60 * 24);
    expect(days).toBeCloseTo(7, 0);
  });
});

describe('validateTrendQuery presets in the gym timezone', () => {
  it("starts this_week on the gym's Monday at 01:30 Manila", () => {
    const now = new Date('2026-12-23T17:30:00Z'); // Thu 24 Dec, 01:30 Manila
    const query = validateTrendQuery({ entity: 'checkins', granularity: 'day', date_range: { preset: 'this_week' } }, now);
    expect(query.from.toISOString()).toBe('2026-12-20T16:00:00.000Z');
    expect(query.to).toEqual(now);
  });
});

describe('validateTrendQuery range limits', () => {
  it('refuses a day trend longer than a year, and allows the same span by month', () => {
    const range = { from: '2020-01-01', to: '2026-06-30' };
    expect(() => validateTrendQuery({ entity: 'checkins', granularity: 'day', date_range: range })).toThrow(/at most 366 days/);
    expect(() => validateTrendQuery({ entity: 'checkins', granularity: 'month', date_range: range })).toThrow(/at most 1096 days/);
    expect(() =>
      validateTrendQuery({ entity: 'checkins', granularity: 'day', date_range: { from: '2026-01-01', to: '2026-12-31' } }),
    ).not.toThrow();
    expect(() =>
      validateTrendQuery({ entity: 'checkins', granularity: 'month', date_range: { from: '2024-01-01', to: '2026-12-31' } }),
    ).not.toThrow();
  });

  it('refuses a range that ends before it starts', () => {
    expect(() =>
      validateTrendQuery({ entity: 'checkins', granularity: 'day', date_range: { from: '2026-12-31', to: '2026-12-01' } }),
    ).toThrow(/on or before/);
  });

  it('refuses last_n_days over 366', () => {
    expect(() => validateTrendQuery({ entity: 'checkins', granularity: 'day', date_range: { last_n_days: 5000 } })).toThrow(
      /1 to 366/,
    );
  });
});
