import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../common/prisma/prisma.service';
import { MemberStatus, PrSubmissionStatus } from '../../../../common/enums';
import { effectiveMemberStatus } from '../../../members/domain/membership-expiry';

@Injectable()
export class LeaderboardRepository {
  constructor(private readonly prisma: PrismaService) {}

  // ── Member lookup ──────────────────────────────────────────────────────────

  // `status` is the membership's current status (`effectiveMemberStatus`): EXPIRED once the expiry date has passed
  // in the gym's timezone, even before the nightly expiry job writes it.

  async findMemberByUserId(userId: string, gymId: string): Promise<{ id: string; status: string } | null> {
    const member = await this.prisma.gymMember.findUnique({
      where: { gymId_userId: { gymId, userId } },
      select: { id: true, status: true, expiryDate: true, gym: { select: { timezone: true } } },
    });
    return member ? { id: member.id, status: effectiveMemberStatus(member, member.gym.timezone) } : null;
  }

  /** Members who deleted their account are left out: nothing new is written onto them. */
  async findMemberInGym(memberId: string, gymId: string): Promise<{ id: string; status: string; userId: string } | null> {
    const member = await this.prisma.gymMember.findFirst({
      where: { id: memberId, gymId, status: { not: MemberStatus.DELETED } },
      select: { id: true, status: true, userId: true, expiryDate: true, gym: { select: { timezone: true } } },
    });
    return member
      ? { id: member.id, status: effectiveMemberStatus(member, member.gym.timezone), userId: member.userId }
      : null;
  }

  // ── Exercises ──────────────────────────────────────────────────────────────

  listExercises(gymId: string) {
    return this.prisma.exercise.findMany({
      where: {
        isActive: true,
        OR: [{ gymId: null }, { gymId }],
      },
      select: { id: true, name: true, category: true, gymId: true },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });
  }

  findExerciseById(exerciseId: string) {
    return this.prisma.exercise.findUnique({
      where: { id: exerciseId },
      select: { id: true, name: true, category: true, gymId: true, isActive: true },
    });
  }

  createGymExercise(gymId: string, name: string, category: string) {
    return this.prisma.exercise.create({
      data: { gymId, name, category },
      select: { id: true, name: true, category: true, gymId: true },
    });
  }

  // ── Leaderboard config ─────────────────────────────────────────────────────

  getLeaderboardConfig(gymId: string) {
    return this.prisma.gymLeaderboardExercise.findMany({
      where: { gymId },
      select: {
        id: true,
        displayOrder: true,
        isActive: true,
        exercise: { select: { id: true, name: true, category: true } },
      },
      orderBy: { displayOrder: 'asc' },
    });
  }

  /**
   * Saves the gym's whole leaderboard config in one transaction: each listed lift is upserted, and every
   * other lift of the gym is switched off, so a lift left out of the list leaves the leaderboard.
   */
  async replaceLeaderboardConfig(
    gymId: string,
    items: { exerciseId: string; isActive: boolean; displayOrder: number }[],
    enabledByUserId: string,
  ): Promise<void> {
    await this.prisma.$transaction([
      ...items.map(({ exerciseId, isActive, displayOrder }) =>
        this.prisma.gymLeaderboardExercise.upsert({
          where: { gymId_exerciseId: { gymId, exerciseId } },
          create: { gymId, exerciseId, isActive, displayOrder, enabledByUserId },
          update: { isActive, displayOrder },
          select: { id: true },
        }),
      ),
      this.prisma.gymLeaderboardExercise.updateMany({
        where: { gymId, isActive: true, exerciseId: { notIn: items.map((item) => item.exerciseId) } },
        data: { isActive: false },
      }),
    ]);
  }

  // ── Photo upload (delegates to StoragePort — no DB op here) ───────────────

  // ── PR submissions ─────────────────────────────────────────────────────────

  createSubmission(data: {
    gymId: string;
    memberId: string;
    exerciseId: string;
    weightKg: number;
    reps: number;
    estimated1rm: number;
    photoUrl: string;
    status: string;
    submissionType: string;
    submittedByUserId: string;
    notes?: string;
  }) {
    return this.prisma.memberPrSubmission.create({
      data: {
        gymId: data.gymId,
        memberId: data.memberId,
        exerciseId: data.exerciseId,
        weightKg: data.weightKg,
        reps: data.reps,
        estimated1rm: data.estimated1rm,
        photoUrl: data.photoUrl,
        status: data.status,
        submissionType: data.submissionType,
        submittedByUserId: data.submittedByUserId,
        notes: data.notes,
      },
      select: this.submissionSelect(),
    });
  }

  findSubmissionById(submissionId: string, gymId: string) {
    return this.prisma.memberPrSubmission.findFirst({
      where: { id: submissionId, gymId },
      select: this.submissionSelect(),
    });
  }

  listPendingSubmissions(gymId: string) {
    return this.prisma.memberPrSubmission.findMany({
      where: { gymId, status: PrSubmissionStatus.PENDING },
      select: this.submissionSelect(),
      orderBy: { submittedAt: 'asc' },
    });
  }

  /** Approves a PENDING submission. Null when it was no longer pending (another reviewer was first). */
  approveSubmission(submissionId: string, gymId: string, reviewedByUserId: string) {
    return this.review(submissionId, gymId, {
      status: PrSubmissionStatus.APPROVED,
      reviewedByUserId,
      reviewedAt: new Date(),
    });
  }

  /** Rejects a PENDING submission. Null when it was no longer pending (another reviewer was first). */
  rejectSubmission(
    submissionId: string,
    gymId: string,
    reviewedByUserId: string,
    rejectionReason: string,
  ) {
    return this.review(submissionId, gymId, {
      status: PrSubmissionStatus.REJECTED,
      reviewedByUserId,
      reviewedAt: new Date(),
      rejectionReason,
    });
  }

  /** The status change is conditional on PENDING, so two reviews at once can't both apply. */
  private async review(
    submissionId: string,
    gymId: string,
    data: { status: PrSubmissionStatus; reviewedByUserId: string; reviewedAt: Date; rejectionReason?: string },
  ) {
    const { count } = await this.prisma.memberPrSubmission.updateMany({
      where: { id: submissionId, gymId, status: PrSubmissionStatus.PENDING },
      data,
    });
    if (count !== 1) return null;
    return this.prisma.memberPrSubmission.findFirst({
      where: { id: submissionId, gymId },
      select: this.submissionSelect(),
    });
  }

  // ── Leaderboard queries ────────────────────────────────────────────────────

  /** Best APPROVED 1RM per member for a single exercise. */
  async getExerciseLeaderboard(gymId: string, exerciseId: string, limit = 10) {
    const rows = await this.prisma.memberPrSubmission.groupBy({
      by: ['memberId'],
      where: { gymId, exerciseId, status: PrSubmissionStatus.APPROVED },
      _max: { estimated1rm: true },
      orderBy: { _max: { estimated1rm: 'desc' } },
      take: limit,
    });

    if (rows.length === 0) return [];

    const bestSubmissions = await Promise.all(
      rows.map(async (row) => {
        const sub = await this.prisma.memberPrSubmission.findFirst({
          where: {
            gymId,
            exerciseId,
            memberId: row.memberId,
            status: PrSubmissionStatus.APPROVED,
            estimated1rm: row._max.estimated1rm ?? undefined,
          },
          select: {
            id: true,
            weightKg: true,
            reps: true,
            estimated1rm: true,
            photoUrl: true,
            submittedAt: true,
            member: {
              select: { user: { select: { id: true, fullName: true } } },
            },
          },
          orderBy: { submittedAt: 'desc' },
        });
        return sub;
      }),
    );

    return bestSubmissions
      .filter((s) => s !== null)
      .map((s, index) => ({ rank: index + 1, ...s! }));
  }

  /** All enabled exercises for a gym with their top entry (for the full board view). */
  async getFullLeaderboard(gymId: string, topN = 10) {
    const enabledExercises = await this.prisma.gymLeaderboardExercise.findMany({
      where: { gymId, isActive: true },
      select: { exercise: { select: { id: true, name: true, category: true } }, displayOrder: true },
      orderBy: { displayOrder: 'asc' },
    });

    const results = await Promise.all(
      enabledExercises.map(async ({ exercise, displayOrder }) => ({
        exercise,
        displayOrder,
        entries: await this.getExerciseLeaderboard(gymId, exercise.id, topN),
      })),
    );

    return results;
  }

  /** Member's own best approved PR per exercise + any pending. */
  getMyPrs(memberId: string, gymId: string) {
    return this.prisma.memberPrSubmission.findMany({
      where: { memberId, gymId },
      select: {
        id: true,
        weightKg: true,
        reps: true,
        estimated1rm: true,
        photoUrl: true,
        status: true,
        rejectionReason: true,
        submittedAt: true,
        exercise: { select: { id: true, name: true, category: true } },
      },
      orderBy: [{ exerciseId: 'asc' }, { estimated1rm: 'desc' }],
    });
  }

  // ── Shared select shape ────────────────────────────────────────────────────

  private submissionSelect() {
    return {
      id: true,
      gymId: true,
      weightKg: true,
      reps: true,
      estimated1rm: true,
      photoUrl: true,
      status: true,
      submissionType: true,
      notes: true,
      rejectionReason: true,
      submittedAt: true,
      reviewedAt: true,
      exercise: { select: { id: true, name: true, category: true } },
      member: {
        select: {
          id: true,
          membershipNumber: true,
          user: { select: { id: true, fullName: true } },
        },
      },
      submittedByUser: { select: { id: true, fullName: true } },
      reviewedByUser: { select: { id: true, fullName: true } },
    } as const;
  }
}
