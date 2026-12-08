import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../common/prisma/prisma.service';
import { localDayBounds, localMonthBoundsSql } from '../../../../common/prisma/local-day-bounds';

export interface FitnessPlanMember {
  memberId: string;
  gymId: string;
  timezone: string;
  profile: {
    sex: string | null;
    age: number | null;
    heightCm: number | null;
    weightKg: number | null;
    targetWeightKg: number | null;
    activityLevel: string | null;
    fitnessGoal: string | null;
    healthCaution: boolean;
    healthDataConsentAt: Date | null;
  } | null;
}

export interface CreateFitnessPlanData {
  memberId: string;
  gymId: string;
  calculatorVersion: number;
  sex: string;
  age: number;
  heightCm: number;
  weightKg: number;
  targetWeightKg: number | null;
  activityLevel: string;
  fitnessGoal: string;
  direction: string;
  goalPace: string | null;
  bmrKcal: number;
  tdeeKcal: number;
  targetKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  waterMl: number;
  weeklyRateKg: number;
  /** YYYY-MM-DD */
  targetDate: string | null;
}

export interface DailyFoodTotals {
  entries: number;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

const PLAN_SELECT = {
  id: true,
  calculatorVersion: true,
  direction: true,
  goalPace: true,
  fitnessGoal: true,
  weightKg: true,
  targetWeightKg: true,
  bmrKcal: true,
  tdeeKcal: true,
  targetKcal: true,
  proteinG: true,
  carbsG: true,
  fatG: true,
  waterMl: true,
  weeklyRateKg: true,
  targetDate: true,
  createdAt: true,
} satisfies Prisma.MemberFitnessPlanSelect;

export type StoredFitnessPlan = Prisma.MemberFitnessPlanGetPayload<{ select: typeof PLAN_SELECT }>;

@Injectable()
export class FitnessPlanRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** The member with the profile fields the calculator needs, or null if not in this gym. */
  async findMember(memberId: string, gymId: string): Promise<FitnessPlanMember | null> {
    const member = await this.prisma.gymMember.findFirst({
      where: { id: memberId, gymId },
      select: {
        id: true,
        gym: { select: { id: true, timezone: true } },
        profile: {
          select: {
            sex: true,
            age: true,
            heightCm: true,
            weightKg: true,
            targetWeightKg: true,
            activityLevel: true,
            fitnessGoal: true,
            healthCaution: true,
            healthDataConsentAt: true,
          },
        },
      },
    });
    if (!member) return null;

    const p = member.profile;
    return {
      memberId: member.id,
      gymId: member.gym.id,
      timezone: member.gym.timezone,
      profile: p
        ? {
            ...p,
            weightKg: p.weightKg === null ? null : Number(p.weightKg),
            targetWeightKg: p.targetWeightKg === null ? null : Number(p.targetWeightKg),
          }
        : null,
    };
  }

  createPlan(data: CreateFitnessPlanData): Promise<StoredFitnessPlan> {
    return this.prisma.memberFitnessPlan.create({
      data: {
        ...data,
        targetDate: data.targetDate ? new Date(`${data.targetDate}T00:00:00Z`) : null,
      },
      select: PLAN_SELECT,
    });
  }

  findLatestPlan(memberId: string): Promise<StoredFitnessPlan | null> {
    return this.prisma.memberFitnessPlan.findFirst({
      where: { memberId },
      orderBy: { createdAt: 'desc' },
      select: PLAN_SELECT,
    });
  }

  /** Logs a weigh-in and makes it the profile's current weight, in one transaction. */
  async recordWeighIn(memberId: string, weightKg: number): Promise<{ weightKg: number; loggedAt: Date }> {
    const now = new Date();
    const [log] = await this.prisma.$transaction([
      this.prisma.memberWeightLog.create({
        data: { memberId, weightKg },
        select: { weightKg: true, loggedAt: true },
      }),
      this.prisma.memberProfile.upsert({
        where: { memberId },
        create: { memberId, weightKg, updatedAt: now },
        update: { weightKg, updatedAt: now },
      }),
    ]);
    return { weightKg: Number(log.weightKg), loggedAt: log.loggedAt };
  }

  /** The most recent plan saved before `before`: the plan that was active at that moment. */
  findPlanActiveAt(memberId: string, before: Date): Promise<StoredFitnessPlan | null> {
    return this.prisma.memberFitnessPlan.findFirst({
      where: { memberId, createdAt: { lt: before } },
      orderBy: { createdAt: 'desc' },
      select: PLAN_SELECT,
    });
  }

  dayBounds(date: string, timeZone: string): Promise<{ start: Date; end: Date }> {
    return localDayBounds(this.prisma, date, timeZone);
  }

  async sumFoodLogs(memberId: string, range: { start: Date; end: Date }): Promise<DailyFoodTotals> {
    const result = await this.prisma.memberFoodLog.aggregate({
      where: { memberId, loggedAt: { gte: range.start, lt: range.end } },
      _sum: { calories: true, proteinG: true, carbsG: true, fatG: true },
      _count: { _all: true },
    });
    return {
      entries: result._count._all,
      kcal: result._sum.calories ?? 0,
      proteinG: Math.round(Number(result._sum.proteinG ?? 0)),
      carbsG: Math.round(Number(result._sum.carbsG ?? 0)),
      fatG: Math.round(Number(result._sum.fatG ?? 0)),
    };
  }

  /**
   * Calories and protein eaten per local day (YYYY-MM-DD in `timeZone`) of `month`; days without meals are absent.
   * `estimatedEntries` counts meals with a calorie estimate (a meal logged without one adds nothing to kcal).
   */
  sumFoodLogsByDay(memberId: string, month: string, timeZone: string): Promise<FoodDayRow[]> {
    const { start, end } = localMonthBoundsSql(month, timeZone);
    return this.sumFoodLogsBetween(memberId, start, end, timeZone);
  }

  /** As sumFoodLogsByDay, from the start of `month` up to now. */
  sumFoodLogsByDaySince(memberId: string, month: string, timeZone: string): Promise<FoodDayRow[]> {
    return this.sumFoodLogsBetween(memberId, localMonthBoundsSql(month, timeZone).start, Prisma.sql`NOW()`, timeZone);
  }

  /**
   * The plans that can apply to `month`, oldest first: the one active when the month starts, plus any saved during
   * it. The targets on a day are the latest of these saved by then.
   */
  listPlanTargetsForMonth(memberId: string, month: string, timeZone: string): Promise<PlanTargetRow[]> {
    const { start, end } = localMonthBoundsSql(month, timeZone);
    return this.listPlanTargetsBetween(memberId, start, end);
  }

  /** As listPlanTargetsForMonth, from the start of `month` up to now. */
  listPlanTargetsSince(memberId: string, month: string, timeZone: string): Promise<PlanTargetRow[]> {
    return this.listPlanTargetsBetween(memberId, localMonthBoundsSql(month, timeZone).start, Prisma.sql`NOW()`);
  }

  private sumFoodLogsBetween(memberId: string, start: Prisma.Sql, end: Prisma.Sql, timeZone: string): Promise<FoodDayRow[]> {
    return this.prisma.$queryRaw`
      SELECT to_char(logged_at AT TIME ZONE ${timeZone}, 'YYYY-MM-DD') AS "date",
             COUNT(*)::int                                            AS "entries",
             COUNT(calories)::int                                     AS "estimatedEntries",
             COALESCE(SUM(calories), 0)::int                          AS "kcal",
             COALESCE(SUM(protein_g), 0)::float8                      AS "proteinG"
      FROM member_food_logs
      WHERE member_id = ${memberId}::uuid AND logged_at >= ${start} AND logged_at < ${end}
      GROUP BY 1
      ORDER BY 1`;
  }

  private listPlanTargetsBetween(memberId: string, start: Prisma.Sql, end: Prisma.Sql): Promise<PlanTargetRow[]> {
    return this.prisma.$queryRaw`
      SELECT created_at AS "createdAt", target_kcal AS "targetKcal", protein_g AS "proteinG"
      FROM member_fitness_plans
      WHERE member_id = ${memberId}::uuid
        AND created_at < ${end}
        AND created_at >= COALESCE(
          (SELECT MAX(created_at) FROM member_fitness_plans WHERE member_id = ${memberId}::uuid AND created_at < ${start}),
          '-infinity'::timestamptz
        )
      ORDER BY created_at`;
  }
}

export interface FoodDayRow {
  date: string;
  entries: number;
  estimatedEntries: number;
  kcal: number;
  /** Not rounded, so a day is judged on what was eaten (135.8 g must not count as 136). */
  proteinG: number;
}

export interface PlanTargetRow {
  createdAt: Date;
  targetKcal: number;
  proteinG: number;
}
