import { Injectable } from '@nestjs/common';
import { MemberStatus } from '../../../../common/enums';
import { PrismaService } from '../../../../common/prisma/prisma.service';
import { literalLikeText } from '../../../../common/prisma/like-pattern';
import { addDays, startOfLocalDayUtc } from '../../../../common/time/local-date';
import { METRIC_ENTITIES, type MetricQuery } from '../../application/tools/metric.whitelist';
import type { TrendQuery, TrendGranularity } from '../../application/tools/trend.whitelist';
import { toGymLocalTime } from '../../domain/gym-local-time';

interface MetricDelegate {
  count(args: { where: object }): Promise<number>;
  aggregate(args: object): Promise<Record<string, Record<string, number | null>>>;
  groupBy(args: object): Promise<Array<Record<string, unknown>>>;
}

interface TrendRow {
  period: Date;
  value: bigint | number;
}

@Injectable()
export class InsightsRepository {
  constructor(private readonly prisma: PrismaService) {}

  // ── Metric tool ────────────────────────────────────────────────────────────

  async runMetric(gymId: string, query: MetricQuery) {
    const delegate = this.delegateFor(query.entity);
    const where = this.buildWhere(gymId, query);

    if (query.groupBy) {
      const rows = await delegate.groupBy({ by: [query.groupBy], where, ...this.aggregateArgs(query) });
      return {
        groupedBy: query.groupBy,
        rows: rows.map((row) => ({ group: String(row[query.groupBy!] ?? 'unknown'), value: this.readValue(query, row) })),
      };
    }

    if (query.aggregate === 'count') {
      return { value: await delegate.count({ where }) };
    }

    const result = await delegate.aggregate({ where, ...this.aggregateArgs(query) });
    return { value: this.readValue(query, result) };
  }

  private delegateFor(entity: MetricQuery['entity']): MetricDelegate {
    const map = {
      members: this.prisma.gymMember,
      checkins: this.prisma.checkIn,
      renewals: this.prisma.membershipRenewal,
    };
    return map[entity] as unknown as MetricDelegate;
  }

  private buildWhere(gymId: string, query: MetricQuery): Record<string, unknown> {
    // MembershipRenewal has no direct gymId — scope through the member relation.
    const gymScope = query.entity === 'renewals' ? { member: { gymId } } : { gymId };
    const where: Record<string, unknown> = { ...gymScope, ...query.where };
    // Deleted accounts are kept only for the records; count them only when asked for by status.
    if (query.entity === 'members' && where.status === undefined) where.status = { not: MemberStatus.DELETED };
    if (query.range) {
      where[METRIC_ENTITIES[query.entity].dateField] = {
        ...(query.range.gte ? { gte: query.range.gte } : {}),
        ...(query.range.lte ? { lte: query.range.lte } : {}),
      };
    }
    return where;
  }

  private aggregateArgs(query: MetricQuery): object {
    if (query.aggregate === 'count') return { _count: { _all: true } };
    return { [`_${query.aggregate}`]: { [query.field!]: true } };
  }

  private readValue(query: MetricQuery, row: Record<string, unknown>): number {
    if (query.aggregate === 'count') {
      const count = row._count as { _all: number } | number;
      return typeof count === 'number' ? count : count._all;
    }
    const bucket = row[`_${query.aggregate}`] as Record<string, number | null>;
    return Number(bucket[query.field!] ?? 0);
  }

  // ── Trend tool ─────────────────────────────────────────────────────────────

  async runTrend(gymId: string, query: TrendQuery) {
    const { entity, granularity, field } = query;

    const rows =
      entity === 'checkins'
        ? await this.checkinsTrend(gymId, query)
        : entity === 'members'
          ? await this.membersTrend(gymId, query)
          : await this.renewalsTrend(gymId, query, field === 'amount');

    return {
      granularity,
      entity,
      rows: rows.map((row) => ({
        // A timestamp without zone (the gym's wall clock), which Prisma reads as UTC: its UTC date is the gym's.
        period: row.period instanceof Date ? row.period.toISOString().slice(0, 10) : String(row.period),
        value: Number(row.value),
      })),
    };
  }

  /*
   * Trend periods are the gym's days, weeks and months: timestamps are read at the gym's wall clock
   * (`AT TIME ZONE` with gyms.timezone, a bound parameter) before truncating, and the series runs over those wall-clock
   * periods, so it doesn't depend on the database session's zone. `date_trunc('week')` starts weeks on Monday.
   */
  private checkinsTrend(gymId: string, { granularity, from, to, timeZone }: TrendQuery) {
    const { trunc, interval } = granularityParts(granularity);
    return this.prisma.$queryRaw<TrendRow[]>`
      SELECT series AS period, COALESCE(data.value, 0)::int AS value
      FROM generate_series(
        DATE_TRUNC(${trunc}, ${from}::timestamptz AT TIME ZONE ${timeZone}::text),
        DATE_TRUNC(${trunc}, ${to}::timestamptz AT TIME ZONE ${timeZone}::text),
        ${interval}::interval
      ) AS series
      LEFT JOIN (
        SELECT DATE_TRUNC(${trunc}, c.checked_in_at AT TIME ZONE ${timeZone}::text) AS bucket, COUNT(*)::int AS value
        FROM check_ins c
        WHERE c.gym_id = ${gymId}::uuid AND c.checked_in_at BETWEEN ${from} AND ${to}
        GROUP BY 1
      ) AS data ON data.bucket = series
      ORDER BY series
    `;
  }

  private membersTrend(gymId: string, { granularity, from, to, timeZone }: TrendQuery) {
    const { trunc, interval } = granularityParts(granularity);
    return this.prisma.$queryRaw<TrendRow[]>`
      SELECT series AS period, COALESCE(data.value, 0)::int AS value
      FROM generate_series(
        DATE_TRUNC(${trunc}, ${from}::timestamptz AT TIME ZONE ${timeZone}::text),
        DATE_TRUNC(${trunc}, ${to}::timestamptz AT TIME ZONE ${timeZone}::text),
        ${interval}::interval
      ) AS series
      LEFT JOIN (
        SELECT DATE_TRUNC(${trunc}, gm.joined_at AT TIME ZONE ${timeZone}::text) AS bucket, COUNT(*)::int AS value
        FROM gym_members gm
        WHERE gm.gym_id = ${gymId}::uuid AND gm.joined_at BETWEEN ${from} AND ${to}
        GROUP BY 1
      ) AS data ON data.bucket = series
      ORDER BY series
    `;
  }

  private renewalsTrend(gymId: string, { granularity, from, to, timeZone }: TrendQuery, sumRevenue: boolean) {
    const { trunc, interval } = granularityParts(granularity);
    if (sumRevenue) {
      return this.prisma.$queryRaw<TrendRow[]>`
        SELECT series AS period, COALESCE(data.value, 0)::float AS value
        FROM generate_series(
          DATE_TRUNC(${trunc}, ${from}::timestamptz AT TIME ZONE ${timeZone}::text),
          DATE_TRUNC(${trunc}, ${to}::timestamptz AT TIME ZONE ${timeZone}::text),
          ${interval}::interval
        ) AS series
        LEFT JOIN (
          SELECT DATE_TRUNC(${trunc}, mr.renewed_at AT TIME ZONE ${timeZone}::text) AS bucket, SUM(mr.amount_paid)::float AS value
          FROM membership_renewals mr
          JOIN gym_members gm ON gm.id = mr.member_id
          WHERE gm.gym_id = ${gymId}::uuid AND mr.renewed_at BETWEEN ${from} AND ${to}
          GROUP BY 1
        ) AS data ON data.bucket = series
        ORDER BY series
      `;
    }
    return this.prisma.$queryRaw<TrendRow[]>`
      SELECT series AS period, COALESCE(data.value, 0)::int AS value
      FROM generate_series(
        DATE_TRUNC(${trunc}, ${from}::timestamptz AT TIME ZONE ${timeZone}::text),
        DATE_TRUNC(${trunc}, ${to}::timestamptz AT TIME ZONE ${timeZone}::text),
        ${interval}::interval
      ) AS series
      LEFT JOIN (
        SELECT DATE_TRUNC(${trunc}, mr.renewed_at AT TIME ZONE ${timeZone}::text) AS bucket, COUNT(*)::int AS value
        FROM membership_renewals mr
        JOIN gym_members gm ON gm.id = mr.member_id
        WHERE gm.gym_id = ${gymId}::uuid AND mr.renewed_at BETWEEN ${from} AND ${to}
        GROUP BY 1
      ) AS data ON data.bucket = series
      ORDER BY series
    `;
  }

  // ── Member tools ───────────────────────────────────────────────────────────

  async findMembers(gymId: string, name: string) {
    const rows = await this.prisma.gymMember.findMany({
      where: { gymId, status: { not: MemberStatus.DELETED }, user: { fullName: { contains: literalLikeText(name), mode: 'insensitive' } } },
      take: 5,
      select: { id: true, membershipNumber: true, status: true, user: { select: { fullName: true } } },
    });
    return rows.map((row) => ({
      memberId: row.id,
      name: row.user.fullName,
      membershipNumber: row.membershipNumber,
      status: row.status,
    }));
  }

  /** Name and number of one member of this gym, for describing an action before it runs. Null if not in this gym. */
  async findMemberById(gymId: string, memberId: string) {
    const row = await this.prisma.gymMember.findFirst({
      where: { id: memberId, gymId },
      select: {
        id: true,
        membershipNumber: true,
        status: true,
        expiryDate: true,
        membershipPlanId: true,
        user: { select: { fullName: true } },
        gym: { select: { timezone: true } },
      },
    });
    return row
      ? {
          memberId: row.id,
          name: row.user.fullName,
          membershipNumber: row.membershipNumber,
          status: row.status,
          expiryDate: row.expiryDate,
          timezone: row.gym.timezone,
          hasPlan: row.membershipPlanId !== null,
        }
      : null;
  }

  /**
   * Check-ins of one member on `date` (YYYY-MM-DD), a calendar day in the gym's `timeZone`, plus their latest
   * check-in before that day. Times are the gym's wall clock (`GymLocalTime`), never UTC.
   */
  async getMemberCheckinStatus(gymId: string, memberId: string, date: string, timeZone: string) {
    const member = await this.prisma.gymMember.findFirst({
      where: { id: memberId, gymId },
      select: { id: true, user: { select: { fullName: true } } },
    });
    if (!member) return { found: false };

    const dayStart = startOfLocalDayUtc(date, timeZone);
    const [checkins, previous] = await Promise.all([
      this.prisma.checkIn.findMany({
        where: { memberId, gymId, checkedInAt: { gte: dayStart, lt: startOfLocalDayUtc(addDays(date, 1), timeZone) } },
        orderBy: { checkedInAt: 'desc' },
        select: { checkedInAt: true },
      }),
      this.prisma.checkIn.findFirst({
        where: { memberId, gymId, checkedInAt: { lt: dayStart } },
        orderBy: { checkedInAt: 'desc' },
        select: { checkedInAt: true },
      }),
    ]);

    return {
      found: true,
      member: member.user.fullName,
      date,
      timeZone,
      checkedIn: checkins.length > 0,
      count: checkins.length,
      /** The latest check-in on `date`, or null if none that day. */
      lastCheckInOnDate: checkins[0] ? toGymLocalTime(checkins[0].checkedInAt, timeZone) : null,
      /** The latest check-in before `date` (e.g. yesterday's), or null if they never checked in before it. */
      previousCheckIn: previous ? toGymLocalTime(previous.checkedInAt, timeZone) : null,
    };
  }
}

function granularityParts(gran: TrendGranularity): { trunc: string; interval: string } {
  const map: Record<TrendGranularity, { trunc: string; interval: string }> = {
    day: { trunc: 'day', interval: '1 day' },
    week: { trunc: 'week', interval: '1 week' },
    month: { trunc: 'month', interval: '1 month' },
  };
  return map[gran];
}
