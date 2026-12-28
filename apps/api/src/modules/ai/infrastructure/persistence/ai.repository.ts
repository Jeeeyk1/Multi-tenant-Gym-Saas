import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../common/prisma/prisma.service';
import { localDayBounds } from '../../../../common/prisma/local-day-bounds';
import { localDate } from '../../../../common/time/local-date';
import { costUsdMicros } from '../../../../common/adapters/ai/ai-pricing';
import { groupExerciseOptions } from '../../domain/workout-exercise-options';
import { hasHealthDataConsent } from '../../../members/domain/health-data-consent';
import { effectiveMemberStatus } from '../../../members/domain/membership-expiry';

export interface MemberContext {
  memberId: string;
  userId: string;
  /**
   * The membership's current status (MemberStatus, `effectiveMemberStatus`): EXPIRED once the expiry date has passed
   * in the gym's timezone, even before the nightly job writes it. Member AI is only for ACTIVE members
   * (MemberAiLimitsService.run).
   */
  memberStatus: string;
  fullName: string;
  gymId: string;
  gymName: string;
  organizationId: string;
  timezone: string;
  /**
   * Health data consent (`hasHealthDataConsent`). Without it the health fields below (age, weight, target
   * weight, height, injuries) are null, whatever the profile holds, so no prompt can send them.
   */
  healthDataConsent: boolean;
  age: number | null;
  weightKg: number | null;
  targetWeightKg: number | null;
  heightCm: number | null;
  fitnessGoal: string | null;
  activityLevel: string | null;
  daysPerWeek: number | null;
  experienceLevel: string | null;
  preferredStyle: string | null;
  dietType: string;
  injuries: string | null;
  /** Allergen keys and the member's note. Always loaded: they keep food suggestions safe (allergy-rules.ts). */
  allergies: string[];
  allergyNote: string | null;
  recentCheckInsCount: number;
}

export interface PlanTargets {
  kcal: number;
  proteinG: number;
}

export interface CreateFoodLogData {
  description: string;
  calories?: number;
  proteinG?: number;
  carbsG?: number;
  fatG?: number;
  /** Already checked to be one of this member's uploads. */
  photoUrl?: string;
  /** When the meal counts as eaten. Defaults to now. */
  loggedAt?: Date;
}

export type UpdateFoodLogData = Partial<Omit<CreateFoodLogData, 'loggedAt' | 'photoUrl'>>;

const FOOD_LOG_SELECT = {
  id: true,
  description: true,
  calories: true,
  proteinG: true,
  carbsG: true,
  fatG: true,
  photoUrl: true,
  loggedAt: true,
} as const;

@Injectable()
export class AiRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findMemberContext(memberId: string, gymId: string): Promise<MemberContext | null> {
    const member = await this.prisma.gymMember.findFirst({
      where: { id: memberId, gymId },
      select: {
        id: true,
        userId: true,
        status: true,
        expiryDate: true,
        gym: {
          select: {
            id: true,
            name: true,
            organizationId: true,
            timezone: true,
          },
        },
        user: { select: { fullName: true } },
        profile: {
          select: {
            age: true,
            weightKg: true,
            targetWeightKg: true,
            heightCm: true,
            fitnessGoal: true,
            activityLevel: true,
            daysPerWeek: true,
            experienceLevel: true,
            preferredStyle: true,
            dietType: true,
            injuries: true,
            allergies: true,
            allergyNote: true,
            healthDataConsentAt: true,
          },
        },
        checkIns: {
          where: {
            checkedInAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
          },
          select: { id: true },
        },
      },
    });

    if (!member) return null;
    const profile = member.profile;
    // Health fields are read only with consent; the other fields work without it.
    const health = hasHealthDataConsent(profile) ? profile : null;

    return {
      memberId: member.id,
      userId: member.userId,
      // ACTIVE past the expiry date (gym's day) is expired already, before the nightly job writes it.
      memberStatus: effectiveMemberStatus(member, member.gym.timezone),
      fullName: member.user.fullName,
      gymId: member.gym.id,
      gymName: member.gym.name,
      organizationId: member.gym.organizationId,
      timezone: member.gym.timezone,
      healthDataConsent: health !== null,
      age: health?.age ?? null,
      weightKg: health?.weightKg ? Number(health.weightKg) : null,
      targetWeightKg: health?.targetWeightKg ? Number(health.targetWeightKg) : null,
      heightCm: health?.heightCm ?? null,
      fitnessGoal: member.profile?.fitnessGoal ?? null,
      activityLevel: member.profile?.activityLevel ?? null,
      daysPerWeek: member.profile?.daysPerWeek ?? null,
      experienceLevel: member.profile?.experienceLevel ?? null,
      preferredStyle: member.profile?.preferredStyle ?? null,
      dietType: member.profile?.dietType ?? 'NONE',
      injuries: health?.injuries ?? null,
      allergies: profile?.allergies ?? [],
      allergyNote: profile?.allergyNote ?? null,
      recentCheckInsCount: member.checkIns.length,
    };
  }

  /** Start and end of the current calendar month in `timeZone`, as instants. */
  async monthBounds(timeZone: string): Promise<{ start: Date; end: Date }> {
    const [bounds] = await this.prisma.$queryRaw<{ start: Date; end: Date }[]>`
      SELECT (date_trunc('month', now() AT TIME ZONE ${timeZone}) AT TIME ZONE ${timeZone})                      AS "start",
             ((date_trunc('month', now() AT TIME ZONE ${timeZone}) + interval '1 month') AT TIME ZONE ${timeZone}) AS "end"
    `;
    return bounds;
  }

  /** How many times a member used each feature since `since`, in this gym. */
  async countMemberUsage(userId: string, gymId: string, since: Date): Promise<Map<string, number>> {
    const rows = await this.prisma.aiUsageLog.groupBy({
      by: ['featureKey'],
      where: { userId, gymId, usedAt: { gte: since } },
      _count: { _all: true },
    });
    return new Map(rows.map((r) => [r.featureKey, r._count._all]));
  }

  /**
   * Reserves one use of `feature` for this member if they are under `limit` since
   * `since`. Count and insert happen under a per-member, per-feature advisory lock so
   * concurrent requests are serialised. Returns the reserved row id, or null at the limit.
   */
  reserveMemberUsage(
    ctx: { organizationId: string; gymId: string; userId: string },
    feature: string,
    limit: number,
    since: Date,
  ): Promise<string | null> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${ctx.userId}:${feature}`}))`;
      const used = await tx.aiUsageLog.count({
        where: { userId: ctx.userId, gymId: ctx.gymId, featureKey: feature, usedAt: { gte: since } },
      });
      if (used >= limit) return null;
      const row = await tx.aiUsageLog.create({
        data: {
          organizationId: ctx.organizationId,
          gymId: ctx.gymId,
          userId: ctx.userId,
          featureKey: feature,
          tokensUsed: 0,
          metadata: { status: 'reserved' },
        },
        select: { id: true },
      });
      return row.id;
    });
  }

  /** Records what a reserved call actually used and cost. */
  async completeUsage(id: string, usage: { model: string; inputTokens: number; outputTokens: number }): Promise<void> {
    await this.prisma.aiUsageLog.update({
      where: { id },
      data: {
        model: usage.model,
        inputTokens: usage.inputTokens,
        outputTokens: usage.outputTokens,
        tokensUsed: usage.inputTokens + usage.outputTokens,
        costUsdMicros: costUsdMicros(usage.model, usage.inputTokens, usage.outputTokens),
        metadata: {},
      },
    });
  }

  /** Drops a reservation whose provider call failed (nothing was billed). */
  async releaseUsage(id: string): Promise<void> {
    await this.prisma.aiUsageLog.delete({ where: { id } });
  }

  /** What a member has eaten today (gym timezone), for "what's left today". */
  async sumFoodToday(memberId: string, timeZone: string): Promise<{ kcal: number; proteinG: number }> {
    const today = localDate(new Date(), timeZone);
    const { start, end } = await localDayBounds(this.prisma, today, timeZone);
    const result = await this.prisma.memberFoodLog.aggregate({
      where: { memberId, loggedAt: { gte: start, lt: end } },
      _sum: { calories: true, proteinG: true },
    });
    return { kcal: result._sum.calories ?? 0, proteinG: Math.round(Number(result._sum.proteinG ?? 0)) };
  }

  /** Daily targets from the member's active fitness plan, or null if they have none. */
  async findActivePlanTargets(memberId: string): Promise<PlanTargets | null> {
    const plan = await this.prisma.memberFitnessPlan.findFirst({
      where: { memberId },
      orderBy: { createdAt: 'desc' },
      select: { targetKcal: true, proteinG: true },
    });
    return plan ? { kcal: plan.targetKcal, proteinG: plan.proteinG } : null;
  }

  createFoodLog(memberId: string, data: CreateFoodLogData) {
    return this.prisma.memberFoodLog.create({
      data: {
        memberId,
        description: data.description,
        calories: data.calories,
        proteinG: data.proteinG,
        carbsG: data.carbsG,
        fatG: data.fatG,
        photoUrl: data.photoUrl,
        ...(data.loggedAt && { loggedAt: data.loggedAt }),
      },
      select: FOOD_LOG_SELECT,
    });
  }

  findFoodLog(logId: string, memberId: string) {
    return this.prisma.memberFoodLog.findFirst({ where: { id: logId, memberId }, select: FOOD_LOG_SELECT });
  }

  /**
   * Scoped by member in the write itself, so a meal deleted meanwhile (or someone else's) is a clean
   * "not found" (null) rather than an error. The caller has already checked the edit window.
   */
  async updateFoodLog(logId: string, memberId: string, data: UpdateFoodLogData) {
    const { count } = await this.prisma.memberFoodLog.updateMany({
      where: { id: logId, memberId },
      data: { ...data, updatedAt: new Date() },
    });
    return count === 0 ? null : this.findFoodLog(logId, memberId);
  }

  /** False when there was nothing to delete (already gone, or someone else's). */
  async deleteFoodLog(logId: string, memberId: string): Promise<boolean> {
    const { count } = await this.prisma.memberFoodLog.deleteMany({ where: { id: logId, memberId } });
    return count > 0;
  }

  /** True when one of the member's meals still has this photo. */
  async isFoodPhotoInUse(memberId: string, photoUrl: string): Promise<boolean> {
    return (await this.prisma.memberFoodLog.count({ where: { memberId, photoUrl } })) > 0;
  }

  /** Midday of a calendar day in `timeZone`: where a meal added to a past day is placed. */
  async middayOf(date: string, timeZone: string): Promise<Date> {
    const { start } = await localDayBounds(this.prisma, date, timeZone);
    return new Date(start.getTime() + 12 * 60 * 60 * 1000);
  }

  /** The timezone of the member's gym, or null if the member is not in this gym. */
  async findMemberGymTimezone(memberId: string, gymId: string): Promise<string | null> {
    const member = await this.prisma.gymMember.findFirst({
      where: { id: memberId, gymId },
      select: { gym: { select: { timezone: true } } },
    });
    return member?.gym.timezone ?? null;
  }

  async listFoodLogs(memberId: string, limit: number, day?: { date: string; timezone: string }) {
    let loggedAt: { gte: Date; lt: Date } | undefined;
    if (day) {
      const { start, end } = await localDayBounds(this.prisma, day.date, day.timezone);
      loggedAt = { gte: start, lt: end };
    }
    return this.prisma.memberFoodLog.findMany({
      where: { memberId, loggedAt },
      // Meals added to the same earlier day share a logged_at (midday), so entry order breaks the tie.
      orderBy: [{ loggedAt: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }],
      take: limit,
      select: FOOD_LOG_SELECT,
    });
  }

  async saveWorkoutPlan(memberId: string, gymId: string, suggestion: string): Promise<void> {
    await this.prisma.memberWorkoutPlan.upsert({
      where: { memberId },
      create: { memberId, gymId, suggestion, generatedAt: new Date() },
      update: { suggestion, generatedAt: new Date() },
    });
  }

  getLatestWorkoutPlan(memberId: string) {
    return this.prisma.memberWorkoutPlan.findUnique({
      where: { memberId },
      select: { suggestion: true, generatedAt: true },
    });
  }

  async saveMealPlan(memberId: string, gymId: string, suggestion: string): Promise<void> {
    await this.prisma.memberMealPlan.upsert({
      where: { memberId },
      create: { memberId, gymId, suggestion, generatedAt: new Date() },
      update: { suggestion, generatedAt: new Date() },
    });
  }

  getLatestMealPlan(memberId: string) {
    return this.prisma.memberMealPlan.findUnique({
      where: { memberId },
      select: { suggestion: true, generatedAt: true },
    });
  }

  findLibraryExercise(normalizedName: string) {
    return this.prisma.libraryExercise.findUnique({
      where: { normalizedName },
      select: { isCommon: true, muscleGroup: true, primaryMuscles: true, imagePaths: true },
    });
  }

  async listExercisesGrouped(): Promise<Record<string, string[]>> {
    const rows = await this.prisma.libraryExercise.findMany({
      select: { name: true, category: true, level: true, equipment: true, isCommon: true, primaryMuscles: true },
    });
    return groupExerciseOptions(rows);
  }
}
