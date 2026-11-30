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
 * The instants where a calendar month (YYYY-MM) starts and ends in `timeZone`, as a half-open range [start, end).
 */
export async function localMonthBounds(
  prisma: PrismaService,
  month: string,
  timeZone: string,
): Promise<{ start: Date; end: Date }> {
  const first = `${month}-01`;
  const [bounds] = await prisma.$queryRaw<{ start: Date; end: Date }[]>`
    SELECT (${first}::date::timestamp AT TIME ZONE ${timeZone})                         AS "start",
           ((${first}::date + INTERVAL '1 month')::timestamp AT TIME ZONE ${timeZone}) AS "end"
  `;
  return bounds;
}
