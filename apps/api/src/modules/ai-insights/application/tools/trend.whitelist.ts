import { METRIC_ENTITIES, type MetricEntity, resolveDateRange } from './metric.whitelist';

export type TrendGranularity = 'day' | 'week' | 'month';

export interface TrendQuery {
  entity: MetricEntity;
  granularity: TrendGranularity;
  /** Only valid for renewals — use 'amount' to sum revenue. Omit for count. */
  field?: 'amount';
  from: Date;
  to: Date;
  /** The gym's timezone: periods are the gym's days, weeks (Monday start) and months. */
  timeZone: string;
}

const GRANULARITIES: TrendGranularity[] = ['day', 'week', 'month'];
const DEFAULT_WINDOWS: Record<TrendGranularity, number> = { day: 30, week: 84, month: 365 };
/** Longest from–to span per granularity, in days: a year of days, three years of weeks or months. */
export const MAX_TREND_SPAN_DAYS: Record<TrendGranularity, number> = { day: 366, week: 1096, month: 1096 };

export function validateTrendQuery(raw: Record<string, unknown>, timeZone: string, now: Date = new Date()): TrendQuery {
  const entity = raw.entity as MetricEntity;
  if (!Object.prototype.hasOwnProperty.call(METRIC_ENTITIES, entity)) {
    throw new Error(`Unknown entity "${String(raw.entity)}". Allowed: ${Object.keys(METRIC_ENTITIES).join(', ')}.`);
  }

  const granularity = raw.granularity as TrendGranularity;
  if (!GRANULARITIES.includes(granularity)) {
    throw new Error(`Unknown granularity "${String(raw.granularity)}". Allowed: ${GRANULARITIES.join(', ')}.`);
  }

  const field = raw.field;
  if (field != null && field !== 'amount') {
    throw new Error(`Only "amount" is supported as a trend field.`);
  }
  if (field === 'amount' && entity !== 'renewals') {
    throw new Error(`The "amount" field is only available on the "renewals" entity.`);
  }

  const resolved = resolveDateRange(raw.date_range as Record<string, unknown> | undefined, timeZone, now);
  const from = resolved?.gte ?? daysAgo(DEFAULT_WINDOWS[granularity], now);
  const to = resolved?.lte ?? now;
  if (to.getTime() < from.getTime()) throw new Error('"from" must be on or before "to".');
  const maxDays = MAX_TREND_SPAN_DAYS[granularity];
  if (to.getTime() - from.getTime() > (maxDays + 1) * 86_400_000) {
    throw new Error(`A ${granularity} trend can cover at most ${maxDays} days. Use a shorter range or a coarser granularity.`);
  }

  return { entity, granularity, field: field as TrendQuery['field'], from, to, timeZone };
}

function daysAgo(n: number, from: Date): Date {
  return new Date(from.getTime() - n * 86_400_000);
}
