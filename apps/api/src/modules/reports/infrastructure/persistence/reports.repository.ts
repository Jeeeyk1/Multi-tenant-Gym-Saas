import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../common/prisma/prisma.service';

export interface CheckinsTrendRow {
  date: Date;
  count: number;
}

@Injectable()
export class ReportsRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Daily check-in counts for the last `days` days (inclusive of today),
   * zero-filled for days with no check-ins. Days are the gym's calendar days (`gyms.timezone`),
   * not the database session's.
   */
  getCheckinsTrend(gymId: string, days: number): Promise<CheckinsTrendRow[]> {
    return this.prisma.$queryRaw<CheckinsTrendRow[]>`
      WITH gym AS (
        SELECT timezone, (now() AT TIME ZONE timezone)::date AS today FROM gyms WHERE id = ${gymId}::uuid
      )
      SELECT d::date AS date, COUNT(c.id)::int AS count
      FROM gym
      CROSS JOIN generate_series(gym.today - (${days}::int - 1), gym.today, interval '1 day') AS d
      LEFT JOIN check_ins c
        ON c.gym_id = ${gymId}::uuid
        AND (c.checked_in_at AT TIME ZONE gym.timezone)::date = d::date
      GROUP BY d
      ORDER BY d;
    `;
  }
}
