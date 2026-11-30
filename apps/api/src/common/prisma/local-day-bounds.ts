import { Prisma } from '@prisma/client';
import type { PrismaService } from './prisma.service';

/**
 * The instants where a calendar day (YYYY-MM-DD) starts and ends in `timeZone`,
 * as a half-open range [start, end). Postgres does the conversion so DST is handled.
 * Use with `{ gte: start, lt: end }` so queries keep using (…, timestamp) indexes.
 */
export async function localDayBounds(
  prisma: PrismaService,
  date: string,
  timeZone: string,
): Promise<{ start: Date; end: Date }> {
  const [bounds] = await prisma.$queryRaw<{ start: Date; end: Date }[]>`
    SELECT (${date}::date::timestamp AT TIME ZONE ${timeZone})       AS "start",
           ((${date}::date + 1)::timestamp AT TIME ZONE ${timeZone}) AS "end"
  `;
  return bounds;
}

/**
 * SQL for the instants where a calendar month (YYYY-MM) starts and ends in `timeZone`, to inline in a query's WHERE
 * as a half-open range [start, end) — no separate round trip, and the timestamp index is still used.
 */
export function localMonthBoundsSql(month: string, timeZone: string): { start: Prisma.Sql; end: Prisma.Sql } {
  const first = `${month}-01`;
  return {
    start: Prisma.sql`(${first}::date::timestamp AT TIME ZONE ${timeZone})`,
    end: Prisma.sql`((${first}::date + INTERVAL '1 month')::timestamp AT TIME ZONE ${timeZone})`,
  };
}
