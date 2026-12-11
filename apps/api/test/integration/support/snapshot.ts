import type { PrismaService } from '../../../src/common/prisma/prisma.service';
import type { GymWorld } from './world';

/**
 * The state of a gym's fixture records that a request from another gym could change. Compared before and
 * after a sweep to show that refused requests changed nothing.
 */
export async function snapshotGym(prisma: PrismaService, g: GymWorld) {
  const memberIds = [g.member1.memberId, g.member2.memberId];
  return {
    members: await prisma.gymMember.findMany({
      where: { gymId: g.gymId },
      select: { id: true, status: true, expiryDate: true, membershipPlanId: true, deletedAt: true },
      orderBy: { id: 'asc' },
    }),
    staff: await prisma.gymStaff.findMany({
      where: { gymId: g.gymId },
      select: { id: true, isActive: true, roles: { select: { roleId: true }, orderBy: { roleId: 'asc' } } },
      orderBy: { id: 'asc' },
    }),
    staffInvitations: await prisma.staffInvitation.findMany({ where: { gymId: g.gymId }, orderBy: { id: 'asc' } }),
    plans: await prisma.membershipPlan.findMany({ where: { gymId: g.gymId }, orderBy: { id: 'asc' } }),
    conversations: await prisma.conversation.findMany({
      where: { gymId: g.gymId },
      select: { id: true, name: true, archivedAt: true, requiresApproval: true, _count: { select: { members: true } } },
      orderBy: { id: 'asc' },
    }),
    messages: await prisma.message.findMany({
      where: { conversation: { gymId: g.gymId } },
      select: { id: true, content: true, isDeleted: true, isPinned: true, _count: { select: { reactions: true, reports: true } } },
      orderBy: { id: 'asc' },
    }),
    joinRequests: await prisma.conversationJoinRequest.findMany({ where: { gymId: g.gymId }, orderBy: { id: 'asc' } }),
    checkIns: await prisma.checkIn.findMany({ where: { gymId: g.gymId }, orderBy: { id: 'asc' } }),
    announcements: await prisma.announcement.findMany({ where: { gymId: g.gymId }, orderBy: { id: 'asc' } }),
    submissions: await prisma.memberPrSubmission.findMany({ where: { gymId: g.gymId }, orderBy: { id: 'asc' } }),
    leaderboard: await prisma.gymLeaderboardExercise.findMany({ where: { gymId: g.gymId }, orderBy: { id: 'asc' } }),
    badges: await prisma.memberBadge.findMany({ where: { gymId: g.gymId }, orderBy: { id: 'asc' } }),
    milestoneBadges: await prisma.exerciseMilestoneBadge.count({ where: { exerciseId: g.leaderboardExerciseId } }),
    foodLogs: await prisma.memberFoodLog.findMany({ where: { memberId: { in: memberIds } }, orderBy: { id: 'asc' } }),
    weightLogs: await prisma.memberWeightLog.count({ where: { memberId: { in: memberIds } } }),
    renewals: await prisma.membershipRenewal.count({ where: { memberId: { in: memberIds } } }),
    routines: await prisma.workoutRoutine.findMany({ where: { gymId: g.gymId }, orderBy: { id: 'asc' } }),
    sessions: await prisma.workoutSession.count({ where: { OR: [{ gymId: g.gymId }, { routineId: g.routineId }] } }),
    invoices: await prisma.invoice.findMany({ where: { id: g.invoiceId } }),
  };
}
