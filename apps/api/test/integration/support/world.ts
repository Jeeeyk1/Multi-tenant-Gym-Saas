import { randomBytes, randomUUID } from 'node:crypto';
import * as bcrypt from 'bcrypt';
import type { PrismaService } from '../../../src/common/prisma/prisma.service';
import {
  BadgeSource,
  ConversationType,
  InvoiceStatus,
  LibraryExerciseCategory,
  LibraryExerciseLevel,
  LibraryMuscle,
  MemberStatus,
  StaffRole,
  SubscriptionStatus,
} from '../../../src/common/enums';

/** Password for every fixture user in the throwaway integration database. Not a real credential. */
export const PASSWORD = 'integration-test-only-password'; // gitleaks:allow

export interface Person {
  userId: string;
  email: string;
}

export interface GymWorld {
  orgId: string;
  orgSlug: string;
  gymId: string;
  gymCode: string;
  subscriptionId: string;
  invoiceId: string;
  planId: string;
  owner: Person & { staffId: string };
  staff: Person & { staffId: string };
  trainer: Person & { staffId: string };
  member1: Person & { memberId: string; qrCodeToken: string };
  member2: Person & { memberId: string; qrCodeToken: string };
  generalConversationId: string;
  channelId: string;
  messageId: string;
  joinRequestId: string;
  checkinId: string;
  announcementId: string;
  leaderboardExerciseId: string;
  submissionId: string;
  customBadgeId: string;
  memberBadgeId: string;
  foodLogId: string;
  routineId: string;
  sessionId: string;
  libraryExerciseId: string;
  /** An open staff invitation (only what the inviter typed; nobody has accepted it). */
  staffInvitationId: string;
  /** Id for an assistant action a test may store in Redis (none is stored by default). */
  pendingActionId: string;
}

export interface World {
  tag: string;
  a: GymWorld;
  b: GymWorld;
  roleIds: Record<StaffRole, string>;
}

let passwordHash: string | undefined;

/** A unique suffix, so every test file builds its own gyms and people in the shared database. */
export function uniqueTag(): string {
  return randomBytes(4).toString('hex');
}

export function uniqueEmail(label: string): string {
  return `${label}-${uniqueTag()}@example.com`;
}

/**
 * Two gyms, A and B, each in its own organization with an ACTIVE subscription and an open invoice, and with
 * an owner, a staff member, a trainer, two members, a plan, the General conversation plus a channel, a
 * message, a join request, a check-in, an announcement, a leaderboard exercise with a pending PR, a badge,
 * a food log, a routine, a workout and an open staff invitation. Everyone signs in with PASSWORD.
 */
export async function buildWorld(prisma: PrismaService): Promise<World> {
  passwordHash ??= await bcrypt.hash(PASSWORD, 10);
  const tag = uniqueTag();
  const roles = await prisma.role.findMany({ where: { name: { in: Object.values(StaffRole) } } });
  const roleIds = Object.fromEntries(roles.map((r) => [r.name, r.id])) as Record<StaffRole, string>;
  const plan = await prisma.plan.findFirstOrThrow({ where: { tier: 'GROWTH' } });

  const a = await buildGym(prisma, `${tag}a`, roleIds, plan.id);
  const b = await buildGym(prisma, `${tag}b`, roleIds, plan.id);
  return { tag, a, b, roleIds };
}

async function buildGym(
  prisma: PrismaService,
  tag: string,
  roleIds: Record<StaffRole, string>,
  saasPlanId: string,
): Promise<GymWorld> {
  const hash = passwordHash as string;
  const org = await prisma.organization.create({ data: { name: `Org ${tag}`, slug: `org-${tag}` } });
  const now = new Date();
  const monthLater = new Date(now.getTime() + 30 * 86_400_000);

  const subscription = await prisma.subscription.create({
    data: {
      organizationId: org.id,
      planId: saasPlanId,
      status: SubscriptionStatus.ACTIVE,
      currentPeriodStart: now,
      currentPeriodEnd: monthLater,
    },
  });
  const invoice = await prisma.invoice.create({
    data: {
      organizationId: org.id,
      subscriptionId: subscription.id,
      invoiceNumber: `INV-${tag}`.toUpperCase(),
      status: InvoiceStatus.OPEN,
      amount: 1299,
      dueAt: monthLater,
    },
  });

  const gym = await prisma.gym.create({
    data: {
      organizationId: org.id,
      name: `Gym ${tag}`,
      code: `INT${tag}`.toUpperCase(),
      is247: true,
      profile: { create: { contactEmail: `gym-${tag}@example.com` } },
    },
  });
  const plan = await prisma.membershipPlan.create({
    data: { gymId: gym.id, name: 'Monthly', type: 'MONTHLY', price: 1500, durationDays: 30 },
  });

  const user = (label: string) =>
    prisma.user.create({
      data: {
        email: `${label}-${tag}@example.com`,
        passwordHash: hash,
        fullName: `${label} ${tag}`,
        emailVerifiedAt: now,
      },
    });
  const staffUser = async (label: string, role: StaffRole) => {
    const u = await user(label);
    const staff = await prisma.gymStaff.create({
      data: { gymId: gym.id, userId: u.id, roles: { create: { roleId: roleIds[role] } } },
    });
    return { userId: u.id, email: u.email, staffId: staff.id };
  };
  const memberUser = async (label: string, n: number) => {
    const u = await user(label);
    const qrCodeToken = randomBytes(32).toString('hex');
    const member = await prisma.gymMember.create({
      data: {
        gymId: gym.id,
        userId: u.id,
        membershipPlanId: plan.id,
        membershipNumber: `INT-${tag}-${n}`.toUpperCase(),
        status: MemberStatus.ACTIVE,
        qrCodeToken,
        expiryDate: new Date(now.getTime() + 365 * 86_400_000),
        privacy: { create: {} },
      },
    });
    return { userId: u.id, email: u.email, memberId: member.id, qrCodeToken };
  };

  const owner = await staffUser('owner', StaffRole.OWNER);
  await prisma.organizationMember.create({ data: { organizationId: org.id, userId: owner.userId, role: 'OWNER' } });
  const staff = await staffUser('staff', StaffRole.STAFF);
  const trainer = await staffUser('trainer', StaffRole.TRAINER);
  const member1 = await memberUser('member1', 1);
  const member2 = await memberUser('member2', 2);

  const general = await prisma.conversation.create({
    data: {
      gymId: gym.id,
      type: ConversationType.COMMUNITY,
      name: 'General',
      isDefault: true,
      members: {
        create: [
          { userId: owner.userId, role: 'MODERATOR' },
          { userId: staff.userId, role: 'MODERATOR' },
          { userId: trainer.userId, role: 'MEMBER' },
          { userId: member1.userId, role: 'MEMBER' },
          { userId: member2.userId, role: 'MEMBER' },
        ],
      },
    },
  });
  const channel = await prisma.conversation.create({
    data: {
      gymId: gym.id,
      type: ConversationType.COMMUNITY,
      name: `Lifting ${tag}`,
      requiresApproval: true,
      createdBy: owner.userId,
      members: { create: [{ userId: owner.userId, role: 'MODERATOR' }, { userId: member1.userId, role: 'MEMBER' }] },
    },
  });
  const message = await prisma.message.create({
    data: { conversationId: general.id, senderId: member1.userId, content: `Hello from ${tag}` },
  });
  const joinRequest = await prisma.conversationJoinRequest.create({
    data: { gymId: gym.id, conversationId: channel.id, userId: member2.userId },
  });

  const checkin = await prisma.checkIn.create({
    data: {
      gymId: gym.id,
      memberId: member1.memberId,
      method: 'MANUAL_STAFF',
      processedBy: staff.userId,
      checkedInAt: new Date(now.getTime() - 2 * 86_400_000),
      checkedOutAt: new Date(now.getTime() - 2 * 86_400_000 + 3_600_000),
    },
  });

  const announcement = await prisma.announcement.create({
    data: { gymId: gym.id, createdBy: owner.userId, title: `News ${tag}`, content: 'Open late on Friday', status: 'PUBLISHED' },
  });

  const exercise = await prisma.exercise.create({ data: { name: `Press ${tag}`, category: 'CHEST', gymId: gym.id } });
  await prisma.gymLeaderboardExercise.create({
    data: { gymId: gym.id, exerciseId: exercise.id, enabledByUserId: owner.userId },
  });
  const submission = await prisma.memberPrSubmission.create({
    data: {
      gymId: gym.id,
      memberId: member1.memberId,
      exerciseId: exercise.id,
      weightKg: 80,
      reps: 5,
      estimated1rm: 93.33,
      photoUrl: `https://res.cloudinary.com/integration-tests/image/upload/leaderboard/${tag}.jpg`,
      submittedByUserId: member1.userId,
    },
  });

  const customBadge = await prisma.gymCustomBadge.create({
    data: { gymId: gym.id, name: `Loyal ${tag}`, createdByUserId: owner.userId },
  });
  const memberBadge = await prisma.memberBadge.create({
    data: {
      gymId: gym.id,
      memberId: member1.memberId,
      customBadgeId: customBadge.id,
      source: BadgeSource.STAFF_AWARD,
      awardedByUserId: owner.userId,
      category: 'LOYALTY',
    },
  });

  const foodLog = await prisma.memberFoodLog.create({
    data: { memberId: member1.memberId, description: 'Rice and chicken', calories: 600 },
  });
  await prisma.memberWeightLog.create({ data: { memberId: member1.memberId, weightKg: 80 } });

  const libraryExercise = await prisma.libraryExercise.create({
    data: {
      sourceId: `int-${tag}`,
      name: `Int squat ${tag}`,
      normalizedName: `int squat ${tag}`,
      category: LibraryExerciseCategory.STRENGTH,
      level: LibraryExerciseLevel.BEGINNER,
      primaryMuscles: [LibraryMuscle.QUADRICEPS],
    },
  });
  const routine = await prisma.workoutRoutine.create({
    data: {
      gymId: gym.id,
      memberId: member1.memberId,
      name: 'Leg day',
      exercises: { create: { exerciseId: libraryExercise.id, position: 0 } },
    },
  });
  const session = await prisma.workoutSession.create({
    data: {
      gymId: gym.id,
      memberId: member1.memberId,
      workoutType: 'strength',
      startedAt: new Date(now.getTime() - 86_400_000),
      endedAt: new Date(now.getTime() - 86_400_000 + 3_600_000),
      durationMinutes: 60,
      routineId: routine.id,
    },
  });

  const staffInvitation = await prisma.staffInvitation.create({
    data: {
      gymId: gym.id,
      email: `invitee-${tag}@example.com`,
      fullName: `Invitee ${tag}`,
      role: StaffRole.STAFF,
      tokenHash: randomBytes(32).toString('hex'),
      expiresAt: new Date(now.getTime() + 7 * 86_400_000),
      invitedBy: owner.userId,
    },
  });

  return {
    orgId: org.id,
    orgSlug: org.slug,
    gymId: gym.id,
    gymCode: gym.code,
    subscriptionId: subscription.id,
    invoiceId: invoice.id,
    planId: plan.id,
    owner,
    staff,
    trainer,
    member1,
    member2,
    generalConversationId: general.id,
    channelId: channel.id,
    messageId: message.id,
    joinRequestId: joinRequest.id,
    checkinId: checkin.id,
    announcementId: announcement.id,
    leaderboardExerciseId: exercise.id,
    submissionId: submission.id,
    customBadgeId: customBadge.id,
    memberBadgeId: memberBadge.id,
    foodLogId: foodLog.id,
    routineId: routine.id,
    sessionId: session.id,
    libraryExerciseId: libraryExercise.id,
    staffInvitationId: staffInvitation.id,
    pendingActionId: randomUUID(),
  };
}
