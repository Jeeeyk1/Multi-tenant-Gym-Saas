import { describePeriod, resolveDateRange, validateMetricQuery } from './metric.whitelist';

const TZ = 'Asia/Manila';
const validate = (raw: Record<string, unknown>) => validateMetricQuery(raw, TZ);

describe('validateMetricQuery', () => {
  it('rejects an entity outside the whitelist', () => {
    expect(() => validate({ entity: 'invoices', metric: 'count' })).toThrow(/Unknown entity/);
  });

  it('rejects a group_by dimension outside the whitelist', () => {
    expect(() => validate({ entity: 'members', metric: 'count', group_by: 'email' })).toThrow(/Cannot group/);
  });

  it('rejects a filter field outside the whitelist', () => {
    expect(() =>
      validate({ entity: 'checkins', metric: 'count', filters: [{ field: 'memberId', value: 'x' }] }),
    ).toThrow(/Cannot filter/);
  });

  it('requires a whitelisted numeric field for sum/avg', () => {
    expect(() => validate({ entity: 'renewals', metric: 'sum' })).toThrow(/requires a numeric field/);
    expect(() => validate({ entity: 'renewals', metric: 'sum', field: 'secret_column' })).toThrow(
      /requires a numeric field/,
    );
  });

  it('resolves aliases to real columns and never exposes raw column names', () => {
    const query = validate({
      entity: 'renewals',
      metric: 'sum',
      field: 'amount',
      group_by: 'payment_method',
      filters: [{ field: 'payment_method', value: 'CASH' }],
      date_range: { preset: 'this_month' },
    });

    expect(query.entity).toBe('renewals');
    expect(query.field).toBe('amountPaid');
    expect(query.groupBy).toBe('paymentMethod');
    expect(query.where).toEqual({ paymentMethod: 'CASH' });
    expect(query.range?.gte).toBeInstanceOf(Date);
  });

  it('allows a count without a field', () => {
    const query = validate({ entity: 'members', metric: 'count', filters: [{ field: 'status', value: 'ACTIVE' }] });
    expect(query.aggregate).toBe('count');
    expect(query.where).toEqual({ status: 'ACTIVE' });
  });

  it('normalizes a case-insensitive status value to the stored upper-case value', () => {
    const query = validate({ entity: 'members', metric: 'count', filters: [{ field: 'status', value: 'active' }] });
    expect(query.where).toEqual({ status: 'ACTIVE' });
  });

  it('rejects a status value outside the allowed set', () => {
    expect(() =>
      validate({ entity: 'members', metric: 'count', filters: [{ field: 'status', value: 'frozen' }] }),
    ).toThrow(/Invalid value "frozen" for "status"/);
  });
});

describe('resolveDateRange in the gym timezone', () => {
  // 17:30 UTC on Wed 23 Dec is 01:30 on Thu 24 Dec in Manila: the UTC date (the server's, in production) is a day behind.
  const now = new Date('2026-12-23T17:30:00Z');

  it.each([
    // [preset, start of the gym's period as a UTC instant]
    ['today', '2026-12-23T16:00:00.000Z'], // Manila midnight of Thu 24 Dec
    ['this_week', '2026-12-20T16:00:00.000Z'], // Monday 21 Dec, Manila
    ['this_month', '2026-11-30T16:00:00.000Z'], // 1 Dec, Manila
  ])('starts %s at the gym\'s midnight, whatever the server zone', (preset, start) => {
    expect(resolveDateRange({ preset }, TZ, now)?.gte?.toISOString()).toBe(start);
  });

  it.each([
    // [preset, the gym's whole previous period as UTC instants]
    ['yesterday', '2026-12-22T16:00:00.000Z', '2026-12-23T15:59:59.999Z'], // Wed 23 Dec, Manila
    ['last_week', '2026-12-13T16:00:00.000Z', '2026-12-20T15:59:59.999Z'], // Mon 14 to Sun 20 Dec, Manila
    ['last_month', '2026-10-31T16:00:00.000Z', '2026-11-30T15:59:59.999Z'], // November, Manila
  ])("covers %s as the gym's whole previous period", (preset, gte, lte) => {
    const range = resolveDateRange({ preset }, TZ, now);
    expect(range?.gte?.toISOString()).toBe(gte);
    expect(range?.lte?.toISOString()).toBe(lte);
  });

  it("takes yesterday from the gym's date just before and just after Manila midnight", () => {
    // 23:50 Wed 23 Dec in Manila: yesterday is Tue 22 Dec. Ten minutes later it is Wed 23 Dec.
    expect(resolveDateRange({ preset: 'yesterday' }, TZ, new Date('2026-12-23T15:50:00Z'))?.gte?.toISOString()).toBe('2026-12-21T16:00:00.000Z');
    expect(resolveDateRange({ preset: 'yesterday' }, TZ, new Date('2026-12-23T16:00:00Z'))?.gte?.toISOString()).toBe('2026-12-22T16:00:00.000Z');
  });

  it('takes last_month across a year end and last_week from a Monday', () => {
    // 01:30 on 1 Jan 2027 in Manila: last month is December 2026.
    const newYear = resolveDateRange({ preset: 'last_month' }, TZ, new Date('2026-12-31T17:30:00Z'));
    expect(newYear?.gte?.toISOString()).toBe('2026-11-30T16:00:00.000Z');
    expect(newYear?.lte?.toISOString()).toBe('2026-12-31T15:59:59.999Z');
    // 00:30 Monday 21 Dec in Manila: last week is 14 to 20 Dec.
    const monday = resolveDateRange({ preset: 'last_week' }, TZ, new Date('2026-12-20T16:30:00Z'));
    expect(monday?.gte?.toISOString()).toBe('2026-12-13T16:00:00.000Z');
    expect(monday?.lte?.toISOString()).toBe('2026-12-20T15:59:59.999Z');
  });

  it('refuses an unknown preset instead of reading it as all time', () => {
    expect(() => resolveDateRange({ preset: 'last_year' }, TZ, now)).toThrow(/Unknown preset "last_year"/);
  });

  it('uses the zone it is given (a UTC gym is still on 23 Dec)', () => {
    expect(resolveDateRange({ preset: 'today' }, 'UTC', now)?.gte?.toISOString()).toBe('2026-12-23T00:00:00.000Z');
  });

  it('starts the week on Monday, also on a Sunday', () => {
    // 01:30 Sunday 27 Dec in Manila: the week began Monday 21 Dec.
    const sunday = new Date('2026-12-26T17:30:00Z');
    expect(resolveDateRange({ preset: 'this_week' }, TZ, sunday)?.gte?.toISOString()).toBe('2026-12-20T16:00:00.000Z');
  });

  it("starts this month on the gym's 1st when UTC is still in the previous month", () => {
    // 01:30 on 1 Jan in Manila is 17:30 on 31 Dec UTC.
    const newYear = new Date('2026-12-31T17:30:00Z');
    expect(resolveDateRange({ preset: 'this_month' }, TZ, newYear)?.gte?.toISOString()).toBe('2026-12-31T16:00:00.000Z');
  });

  it("reads from/to dates as the gym's whole days", () => {
    const range = resolveDateRange({ from: '2026-12-01', to: '2026-12-24' }, TZ, now);
    expect(range?.gte?.toISOString()).toBe('2026-11-30T16:00:00.000Z');
    expect(range?.lte?.toISOString()).toBe('2026-12-24T15:59:59.999Z');
  });

  it('keeps last_n_days a rolling window back from now', () => {
    expect(resolveDateRange({ last_n_days: 7 }, TZ, now)?.gte?.toISOString()).toBe('2026-12-16T17:30:00.000Z');
  });

  it('caps last_n_days at 366 and refuses anything but a whole number of at least 1', () => {
    expect(resolveDateRange({ last_n_days: 366 }, TZ, now)?.gte?.toISOString()).toBe('2025-12-22T17:30:00.000Z');
    for (const bad of [367, 100000, 0, -5, 2.5, '7', Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => resolveDateRange({ last_n_days: bad }, TZ, now)).toThrow(/whole number from 1 to 366/);
    }
  });

  it('refuses a date it cannot read', () => {
    expect(() => resolveDateRange({ from: 'next tuesday' }, TZ, now)).toThrow(/Invalid date/);
  });
});

describe('describePeriod', () => {
  const TZ = 'Asia/Manila';
  // 01:30 on Thu 24 Dec in Manila (17:30 UTC on Wed 23 Dec).
  const now = new Date('2026-12-23T17:30:00Z');

  it('gives last week as the previous Monday to Sunday in the gym calendar', () => {
    expect(describePeriod(resolveDateRange({ preset: 'last_week' }, TZ, now), TZ, now)).toEqual({
      from: '2026-12-14',
      to: '2026-12-20',
      timeZone: TZ,
    });
  });

  it('gives yesterday and this month as gym days, with an open end meaning today', () => {
    expect(describePeriod(resolveDateRange({ preset: 'yesterday' }, TZ, now), TZ, now)).toMatchObject({ from: '2026-12-23', to: '2026-12-23' });
    expect(describePeriod(resolveDateRange({ preset: 'this_month' }, TZ, now), TZ, now)).toMatchObject({ from: '2026-12-01', to: '2026-12-24' });
  });

  it('gives a rolling window from the day it starts on', () => {
    expect(describePeriod(resolveDateRange({ last_n_days: 7 }, TZ, now), TZ, now)).toMatchObject({ from: '2026-12-17', to: '2026-12-24' });
  });

  it('gives all time as a null start', () => {
    expect(describePeriod(undefined, TZ, now)).toEqual({ from: null, to: '2026-12-24', timeZone: TZ });
  });
});

