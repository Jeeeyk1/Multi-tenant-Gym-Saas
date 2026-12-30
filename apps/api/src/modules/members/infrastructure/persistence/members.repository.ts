import type { Prisma } from '@prisma/client';
import { Injectable } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../../../common/prisma/prisma.service';
import { literalLikeText } from '../../../../common/prisma/like-pattern';
import { MemberStatus, UserTokenType } from '../../../../common/enums';
import { inviteExpiresAt } from '../../../../common/auth/invite-expiry';
import { issueOneTimeToken } from '../../../../common/auth/token-hash';
import { normalizeEmail } from '../../../../common/dto/normalize-email';
import type { DateWindow, DueWindows } from '../../domain/renewals-due';

const MEMBERSHIP_NUMBER_PREFIX = 'MBR';
const SAFE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function generateMembershipNumber(): string {
  const suffix = Array.from({ length: 8 }, () =>
    SAFE_CHARS[Math.floor(Math.random() * SAFE_CHARS.length)],
  ).join('');
  return `${MEMBERSHIP_NUMBER_PREFIX}-${suffix}`;
}

function generateQrToken(): string {
  return randomBytes(32).toString('hex');
}

// Anonymised accounts keep a unique, undeliverable email (.invalid is reserved and never resolves).
const DELETED_NAME = 'Deleted member';
const deletedEmail = (kind: 'member' | 'user', id: string) => `deleted-${kind}-${id}@deleted.invalid`;

export interface MemberForDeletion {
  memberId: string;
  status: string;
  passwordHash: string | null;
  /** Other reasons the login must stay: staff or org roles, or membership at another gym. */
  keepsLogin: boolean;
  /** Staff at this gym chat under the same login, so their chat here stays. */
  isStaffHere: boolean;
}

export interface MemberForRemoval {
  memberId: string;
  userId: string;
  status: string;
  keepsLogin: boolean;
  isStaffHere: boolean;
}

export interface AnonymiseOptions {
  gymId: string;
  anonymiseLogin: boolean;
  isStaffHere: boolean;
}

export interface ProfileUpdateData {
  age?: number;
  weightKg?: number;
  targetWeightKg?: number | null;
  heightCm?: number;
  sex?: string;
  unitSystem?: string;
  fitnessGoal?: string;
  activityLevel?: string;
  daysPerWeek?: number;
  experienceLevel?: string;
  preferredStyle?: string;
  dietType?: string;
  injuries?: string | null;
  allergies?: string[];
  allergyNote?: string | null;
  healthCaution?: boolean;
  /** null withdraws consent; undefined leaves it unchanged. */
  healthDataConsentAt?: Date | null;
  onboardingDone?: boolean;
}

export interface MemberListFilters {
  search?: string;
  /**
   * The status a membership has now (`effectiveMemberStatus`), with `today`: ACTIVE leaves out ACTIVE rows past their
   * expiry date and EXPIRED includes them, before the expiry job writes EXPIRED. Without `today`, the stored status.
   */
  status?: MemberStatus;
  /** The gym's local date (YYYY-MM-DD). */
  today?: string;
  /** Also match membership number and email (callers with members.details). */
  matchDetails?: boolean;
  /** Expiry date window, YYYY-MM-DD inclusive. Lists soonest expiry first. */
  expiryFrom?: string;
  expiryTo?: string;
}

/**
 * The list's status filter on the status each membership has now: an ACTIVE row whose expiry date is before the
 * gym's `today` is expired already, only waiting for the expiry job (same rule as `effectiveMemberStatus`).
 */
function statusWhere(status: MemberStatus | undefined, today: string | undefined): Prisma.GymMemberWhereInput {
  if (!status) return { status: { not: MemberStatus.DELETED } };
  if (!today) return { status };
  const lapsed = { status: MemberStatus.ACTIVE, expiryDate: { lt: new Date(today) } };
  if (status === MemberStatus.ACTIVE) return { status, expiryDate: { gte: new Date(today) } };
  if (status === MemberStatus.EXPIRED) return { OR: [{ status }, lapsed] };
  return { status };
}

@Injectable()
export class MembersRepository {
  constructor(private readonly prisma: PrismaService) {}

  async getGymTimezone(gymId: string): Promise<string> {
    const gym = await this.prisma.gym.findUnique({ where: { id: gymId }, select: { timezone: true } });
    return gym?.timezone ?? 'UTC';
  }

  /** Active members whose expiry date falls in [from, to] (YYYY-MM-DD, inclusive). Uses the (gym_id, expiry_date, status) index. */
  countActiveExpiringBetween(gymId: string, from: string, to: string) {
    return this.prisma.gymMember.count({
      where: { gymId, status: MemberStatus.ACTIVE, expiryDate: { gte: new Date(from), lte: new Date(to) } },
    });
  }

  listActiveExpiringBetween(gymId: string, from: string, to: string, take: number) {
    return this.prisma.gymMember.findMany({
      where: { gymId, status: MemberStatus.ACTIVE, expiryDate: { gte: new Date(from), lte: new Date(to) } },
      orderBy: [{ expiryDate: 'asc' }, { joinedAt: 'asc' }],
      take,
      select: { id: true, membershipNumber: true, expiryDate: true, user: { select: { fullName: true } } },
    });
  }

  /**
   * Expired members: EXPIRED, plus ACTIVE ones whose expiry date is before `today` (the gym's YYYY-MM-DD), which are
   * expired already and only waiting for the nightly expiry job.
   */
  countExpiredMembers(gymId: string, today: string) {
    return this.prisma.gymMember.count({
      where: {
        gymId,
        OR: [
          { status: MemberStatus.EXPIRED },
          { status: MemberStatus.ACTIVE, expiryDate: { lt: new Date(today) } },
        ],
      },
    });
  }

  /**
   * Active members ending in `expiring`, plus active or expired members whose expiry fell in `expired` (an active
   * one there is just waiting for the nightly expiry job). Suspended and deleted members are never due.
   */
  private renewalsDueWhere(gymId: string, windows: DueWindows): Prisma.GymMemberWhereInput {
    const between = ({ from, to }: DateWindow) => ({ gte: new Date(from), lte: new Date(to) });
    const or: Prisma.GymMemberWhereInput[] = [];
    if (windows.expiring) or.push({ status: MemberStatus.ACTIVE, expiryDate: between(windows.expiring) });
    if (windows.expired) {
      or.push({ status: { in: [MemberStatus.ACTIVE, MemberStatus.EXPIRED] }, expiryDate: between(windows.expired) });
    }
    return { gymId, OR: or };
  }

  /** Soonest expiry first; each with the plan the renew dialog prefills from and the last visit. */
  listRenewalsDue(gymId: string, windows: DueWindows, skip: number, take: number) {
    return this.prisma.gymMember.findMany({
      where: this.renewalsDueWhere(gymId, windows),
      skip,
      take,
      select: {
        id: true,
        membershipNumber: true,
        status: true,
        expiryDate: true,
        user: { select: { id: true, fullName: true } },
        membershipPlan: { select: { id: true, name: true, type: true, price: true, durationDays: true } },
        checkIns: { select: { checkedInAt: true }, orderBy: { checkedInAt: 'desc' }, take: 1 },
      },
      orderBy: [{ expiryDate: 'asc' }, { joinedAt: 'asc' }, { id: 'asc' }],
    });
  }

  countRenewalsDue(gymId: string, windows: DueWindows) {
    return this.prisma.gymMember.count({ where: this.renewalsDueWhere(gymId, windows) });
  }

  findUserByEmail(email: string) {
    return this.prisma.user.findUnique({
      where: { email: normalizeEmail(email) },
      select: { id: true },
    });
  }

  findMemberByUserId(gymId: string, userId: string) {
    return this.prisma.gymMember.findUnique({
      where: { gymId_userId: { gymId, userId } },
      select: { id: true },
    });
  }

  findFullMemberByUserId(gymId: string, userId: string) {
    return this.prisma.gymMember.findUnique({
      where: { gymId_userId: { gymId, userId } },
      select: {
        id: true,
        gymId: true,
        membershipNumber: true,
        status: true,
        qrCodeToken: true,
        expiryDate: true,
        joinedAt: true,
        updatedAt: true,
        user: {
          select: { id: true, email: true, fullName: true, phone: true },
        },
        membershipPlan: {
          select: { id: true, name: true, type: true, price: true, durationDays: true },
        },
        privacy: {
          select: { hideCheckinVisibility: true, hideFromMemberList: true },
        },
      },
    });
  }

  /**
   * Upsert privacy flags for a member. Returns the updated row.
   * Privacy rows are created on member registration but this upsert handles
   * the safety case where one is missing.
   */
  upsertMemberPrivacy(
    memberId: string,
    patch: { hideCheckinVisibility?: boolean; hideFromMemberList?: boolean },
  ) {
    return this.prisma.memberPrivacy.upsert({
      where: { memberId },
      create: { memberId, ...patch },
      update: { ...patch, updatedAt: new Date() },
      select: { hideCheckinVisibility: true, hideFromMemberList: true },
    });
  }

  findMemberById(memberId: string, gymId: string) {
    return this.prisma.gymMember.findFirst({
      where: { id: memberId, gymId },
      select: {
        id: true,
        gymId: true,
        membershipNumber: true,
        status: true,
        qrCodeToken: true,
        expiryDate: true,
        joinedAt: true,
        updatedAt: true,
        user: {
          select: { id: true, email: true, fullName: true, phone: true },
        },
        membershipPlan: {
          select: { id: true, name: true, type: true, price: true, durationDays: true },
        },
      },
    });
  }

  findGymById(gymId: string) {
    return this.prisma.gym.findUnique({
      where: { id: gymId },
      select: {
        id: true,
        name: true,
        code: true,
        timezone: true,
        profile: { select: { logoUrl: true, primaryColor: true } },
      },
    });
  }

  findPlanById(planId: string, gymId: string) {
    return this.prisma.membershipPlan.findFirst({
      where: { id: planId, gymId, isActive: true },
      select: { id: true, durationDays: true },
    });
  }

  findDefaultConversation(gymId: string) {
    return this.prisma.conversation.findFirst({
      where: { gymId, isDefault: true },
      select: { id: true },
    });
  }

  /** Shared where-clause for the staff member list and its count. */
  private memberListWhere(gymId: string, filters: MemberListFilters = {}): Prisma.GymMemberWhereInput {
    const { status, today, matchDetails, expiryFrom, expiryTo } = filters;
    const search = filters.search ? literalLikeText(filters.search) : undefined;
    const or: Prisma.GymMemberWhereInput[] = search
      ? [
          { user: { fullName: { contains: search, mode: 'insensitive' } } },
          ...(matchDetails
            ? [
                { membershipNumber: { contains: search, mode: 'insensitive' as const } },
                { user: { email: { contains: search, mode: 'insensitive' as const } } },
              ]
            : []),
        ]
      : [];
    const and: Prisma.GymMemberWhereInput[] = [statusWhere(status, today)];
    if (or.length) and.push({ OR: or });
    if (expiryFrom && expiryTo) and.push({ expiryDate: { gte: new Date(expiryFrom), lte: new Date(expiryTo) } });
    return { gymId, AND: and };
  }

  listMembers(gymId: string, skip: number, take: number, filters: MemberListFilters = {}) {
    return this.prisma.gymMember.findMany({
      where: this.memberListWhere(gymId, filters),
      skip,
      take,
      select: {
        id: true,
        membershipNumber: true,
        status: true,
        expiryDate: true,
        joinedAt: true,
        user: {
          select: { id: true, email: true, fullName: true, phone: true },
        },
        membershipPlan: {
          select: { id: true, name: true, type: true },
        },
      },
      // id breaks ties so pages never repeat or skip a member.
      orderBy: filters.expiryFrom
        ? [{ expiryDate: 'asc' }, { joinedAt: 'asc' }, { id: 'asc' }]
        : [{ joinedAt: 'desc' }, { id: 'asc' }],
    });
  }

  countMembers(gymId: string, filters: MemberListFilters = {}) {
    return this.prisma.gymMember.count({ where: this.memberListWhere(gymId, filters) });
  }

  async findMemberForDeletion(gymId: string, userId: string): Promise<MemberForDeletion | null> {
    const member = await this.prisma.gymMember.findUnique({
      where: { gymId_userId: { gymId, userId } },
      select: { id: true, status: true, user: { select: { passwordHash: true } } },
    });
    if (!member) return null;
    const ties = await this.loginTies(gymId, userId, member.id);
    return { memberId: member.id, status: member.status, passwordHash: member.user.passwordHash, ...ties };
  }

  /** The member staff are removing, with what else the person's login is used for. */
  async findMemberForRemoval(memberId: string, gymId: string): Promise<MemberForRemoval | null> {
    const member = await this.prisma.gymMember.findFirst({
      where: { id: memberId, gymId },
      select: { id: true, userId: true, status: true },
    });
    if (!member) return null;
    const ties = await this.loginTies(gymId, member.userId, member.id);
    return { memberId: member.id, userId: member.userId, status: member.status, ...ties };
  }

  private async loginTies(gymId: string, userId: string, memberId: string) {
    const [otherMemberships, staffRoles, staffHere, orgRoles] = await Promise.all([
      this.prisma.gymMember.count({ where: { userId, id: { not: memberId }, status: { not: MemberStatus.DELETED } } }),
      // Only active staff access keeps the login; a deactivated staff record doesn't.
      this.prisma.gymStaff.count({ where: { userId, isActive: true } }),
      this.prisma.gymStaff.count({ where: { userId, gymId } }),
      this.prisma.organizationMember.count({ where: { userId } }),
    ]);
    return { keepsLogin: otherMemberships + staffRoles + orgRoles > 0, isStaffHere: staffHere > 0 };
  }

  /**
   * Deletes a member's personal, health and progress data and detaches the membership from the
   * person, in one transaction. Renewals and check-ins stay, on a placeholder "Deleted member", so
   * the gym's records still add up. Their chat in this gym is removed unless they are staff here.
   * With `anonymiseLogin`, the login itself is anonymised too: sessions, devices and all chat.
   *
   * Returns the photo URLs to remove from storage once the transaction has committed (PR photos
   * that no other submission uses), or null when the member was already deleted (e.g. a double tap).
   */
  async anonymiseMember(memberId: string, userId: string, opts: AnonymiseOptions): Promise<{ photoUrls: string[] } | null> {
    const now = new Date();
    return this.prisma.$transaction(async (tx) => {
      // Claims the row first: a second, concurrent deletion waits on this row lock and then finds nothing.
      const claimed = await tx.gymMember.updateMany({
        where: { id: memberId, status: { not: MemberStatus.DELETED } },
        data: { status: MemberStatus.DELETED, deletedAt: now, updatedAt: now },
      });
      if (claimed.count === 0) return null;

      const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true } });
      const [prPhotos, foodPhotos] = await Promise.all([
        tx.memberPrSubmission.findMany({ where: { memberId }, select: { photoUrl: true } }),
        tx.memberFoodLog.findMany({ where: { memberId, photoUrl: { not: null } }, select: { photoUrl: true } }),
      ]);
      // Photo URLs come from clients, so one may be shared with (or copied from) another member's submission.
      const prUrls = prPhotos.map((row) => row.photoUrl);
      const sharedPr = await tx.memberPrSubmission.findMany({
        where: { photoUrl: { in: prUrls }, memberId: { not: memberId } },
        select: { photoUrl: true },
      });
      const shared = new Set(sharedPr.map((row) => row.photoUrl));

      const byMember = { where: { memberId } };
      await tx.memberProfile.deleteMany(byMember);
      await tx.memberPrivacy.deleteMany(byMember);
      await tx.memberWeightLog.deleteMany(byMember);
      await tx.memberFoodLog.deleteMany(byMember);
      await tx.memberFitnessPlan.deleteMany(byMember);
      await tx.memberWorkoutPlan.deleteMany(byMember);
      await tx.memberMealPlan.deleteMany(byMember);
      await tx.workoutSet.deleteMany(byMember);
      await tx.workoutSession.deleteMany(byMember);
      await tx.workoutRoutine.deleteMany(byMember);
      await tx.memberPrSubmission.deleteMany(byMember);
      await tx.memberBadge.deleteMany(byMember);
      await tx.memberDeloadWeek.deleteMany(byMember);
      // AI coach chats (messages cascade).
      await tx.aiCoachConversation.deleteMany(byMember);
      await tx.checkIn.updateMany({ where: { memberId, checkedOutAt: null }, data: { checkedOutAt: now } });

      const placeholder = await tx.user.create({
        data: { email: deletedEmail('member', memberId), fullName: DELETED_NAME, isActive: false, deletedAt: now },
        select: { id: true },
      });
      await tx.gymMember.update({
        where: { id: memberId },
        data: {
          userId: placeholder.id,
          qrCodeToken: generateQrToken(),
          promoId: null,
          updatedAt: now,
        },
      });

      // Bulk-invite rows hold the email and name the gym typed in.
      await tx.memberInviteOutbox.deleteMany({ where: { gymId: opts.gymId, email: user.email } });

      if (!opts.anonymiseLogin && !opts.isStaffHere) {
        // The login stays for another gym or role, but their chat here was part of the member side.
        const inThisGym = { conversation: { gymId: opts.gymId } };
        await tx.message.updateMany({ where: { senderId: userId, ...inThisGym }, data: { content: null, metadata: {}, isDeleted: true } });
        await tx.messageReaction.deleteMany({ where: { userId, message: inThisGym } });
        await tx.messageRead.deleteMany({ where: { userId, message: inThisGym } });
        await tx.conversationMember.deleteMany({ where: { userId, ...inThisGym } });
        await tx.conversationJoinRequest.deleteMany({ where: { userId, gymId: opts.gymId } });
        await tx.messageReport.updateMany({ where: { reporterUserId: userId, gymId: opts.gymId }, data: { note: null } });
      }

      if (opts.anonymiseLogin) {
        const byUser = { where: { userId } };
        await tx.refreshToken.deleteMany(byUser);
        await tx.userToken.deleteMany(byUser);
        await tx.deviceToken.deleteMany(byUser);
        await tx.notificationLog.deleteMany(byUser);
        await tx.conversationMember.deleteMany(byUser);
        await tx.conversationJoinRequest.deleteMany(byUser);
        await tx.messageReaction.deleteMany(byUser);
        await tx.messageRead.deleteMany(byUser);
        await tx.announcementRead.deleteMany(byUser);
        await tx.message.updateMany({ where: { senderId: userId }, data: { content: null, metadata: {}, isDeleted: true } });
        // The reports stay for the gyms' moderation history, without the reporter's own words.
        await tx.messageReport.updateMany({ where: { reporterUserId: userId }, data: { note: null } });
        await tx.userBlock.deleteMany({ where: { OR: [{ blockerUserId: userId }, { blockedUserId: userId }] } });
        await tx.user.update({
          where: { id: userId },
          data: {
            email: deletedEmail('user', userId),
            fullName: DELETED_NAME,
            phone: null,
            passwordHash: null,
            isActive: false,
            emailVerifiedAt: null,
            deletedAt: now,
            updatedAt: now,
          },
        });
      }

      const photoUrls = [
        ...prUrls.filter((url) => !shared.has(url)),
        ...foodPhotos.map((row) => row.photoUrl).filter((url): url is string => Boolean(url)),
      ];
      return { photoUrls };
    });
  }

  /**
   * Sets the status only while it is still one of `from`, checked in the same statement, so a request racing
   * another status change (or an account deletion) can't overwrite it. Null when no row matched.
   */
  async updateStatusIf(memberId: string, gymId: string, status: MemberStatus, from: MemberStatus[]) {
    const now = new Date();
    const { count } = await this.prisma.gymMember.updateMany({
      where: { id: memberId, gymId, status: { in: from } },
      data: { status, updatedAt: now },
    });
    if (count === 0) return null;
    return this.prisma.gymMember.findFirst({
      where: { id: memberId, gymId },
      select: { id: true, status: true, updatedAt: true },
    });
  }

  /**
   * Full registration transaction:
   * 1. Create user
   * 2. Generate unique membership_number + qr_code_token
   * 3. Create gym_member
   * 4. Create member_privacy
   * 5. Enroll in default community conversation (if exists)
   * 6. Create invite token
   */
  findMyProfile(memberId: string) {
    return this.prisma.memberProfile.findUnique({
      where: { memberId },
    });
  }

  upsertMyProfile(memberId: string, data: ProfileUpdateData) {
    return this.prisma.memberProfile.upsert({
      where: { memberId },
      create: { memberId, ...data, updatedAt: new Date() },
      update: { ...data, updatedAt: new Date() },
    });
  }

  /**
   * Saves the profile with consent cleared and deletes the plans calculated from the
   * member's health data, in one transaction.
   */
  async withdrawHealthDataConsent(memberId: string, data: ProfileUpdateData) {
    const values = { ...data, healthDataConsentAt: null, updatedAt: new Date() };
    const [profile] = await this.prisma.$transaction([
      this.prisma.memberProfile.upsert({
        where: { memberId },
        create: { memberId, ...values },
        update: values,
      }),
      this.prisma.memberFitnessPlan.deleteMany({ where: { memberId } }),
    ]);
    return profile;
  }

  findProfileByMemberId(memberId: string) {
    return this.prisma.memberProfile.findUnique({ where: { memberId } });
  }

  logWeight(memberId: string, weightKg: number, notes?: string) {
    return this.prisma.memberWeightLog.create({
      data: { memberId, weightKg, notes },
      select: { id: true, weightKg: true, notes: true, loggedAt: true },
    });
  }

  listWeightLogs(memberId: string, limit: number) {
    return this.prisma.memberWeightLog.findMany({
      where: { memberId },
      select: { id: true, weightKg: true, notes: true, loggedAt: true },
      orderBy: { loggedAt: 'desc' },
      take: limit,
    });
  }

  async registerMember(input: {
    gymId: string;
    email: string;
    fullName: string;
    phone?: string;
    planId?: string;
    expiryDate: Date;
  }): Promise<{ memberId: string; userId: string; membershipNumber: string; inviteToken: string }> {
    const expiresAt = inviteExpiresAt();

    const membershipNumber = generateMembershipNumber();
    const qrCodeToken = generateQrToken();
    const inviteToken = issueOneTimeToken();

    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { email: normalizeEmail(input.email), fullName: input.fullName, phone: input.phone },
        select: { id: true },
      });

      const member = await tx.gymMember.create({
        data: {
          gymId: input.gymId,
          userId: user.id,
          membershipPlanId: input.planId ?? null,
          membershipNumber,
          qrCodeToken,
          expiryDate: input.expiryDate,
        },
        select: { id: true },
      });

      await tx.memberPrivacy.create({
        data: { memberId: member.id },
      });

      const defaultConversation = await tx.conversation.findFirst({
        where: { gymId: input.gymId, isDefault: true },
        select: { id: true },
      });

      if (defaultConversation) {
        await tx.conversationMember.create({
          data: { conversationId: defaultConversation.id, userId: user.id },
        });
      }

      await tx.userToken.create({
        data: { userId: user.id, tokenHash: inviteToken.hash, type: UserTokenType.MEMBER_INVITE, expiresAt },
      });

      return {
        memberId: member.id,
        userId: user.id,
        membershipNumber,
        inviteToken: inviteToken.raw,
      };
    });
  }

  // ── Bulk invite ──────────────────────────────────────────────────────────────

  /** Which of the given emails belong to someone who is already a member of this gym. */
  async findEmailsOfGymMembers(gymId: string, emails: string[]): Promise<Set<string>> {
    const found = await this.prisma.user.findMany({
      where: { email: { in: emails.map(normalizeEmail) }, gymMembers: { some: { gymId } } },
      select: { email: true },
    });
    return new Set(found.map((u) => u.email));
  }

  /**
   * Creates one member (no email sent) and enqueues its invite for the async sender,
   * in a single transaction so a created member always has a queued invite. Throws on
   * a per-row failure (e.g. an email taken since validation) so the caller can skip it.
   */
  async bulkCreateMemberWithOutbox(input: {
    gymId: string;
    email: string;
    fullName: string;
    expiryDate: Date;
  }): Promise<void> {
    const expiresAt = inviteExpiresAt();
    const membershipNumber = generateMembershipNumber();
    const qrCodeToken = generateQrToken();
    const inviteToken = issueOneTimeToken();

    await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { email: normalizeEmail(input.email), fullName: input.fullName },
        select: { id: true },
      });

      const member = await tx.gymMember.create({
        data: {
          gymId: input.gymId,
          userId: user.id,
          membershipNumber,
          qrCodeToken,
          expiryDate: input.expiryDate,
        },
        select: { id: true },
      });

      await tx.memberPrivacy.create({ data: { memberId: member.id } });

      const defaultConversation = await tx.conversation.findFirst({
        where: { gymId: input.gymId, isDefault: true },
        select: { id: true },
      });
      if (defaultConversation) {
        await tx.conversationMember.create({
          data: { conversationId: defaultConversation.id, userId: user.id },
        });
      }

      await tx.userToken.create({
        data: { userId: user.id, tokenHash: inviteToken.hash, type: UserTokenType.MEMBER_INVITE, expiresAt },
      });

      await tx.memberInviteOutbox.create({
        data: { gymId: input.gymId, email: input.email, fullName: input.fullName, token: inviteToken.raw },
      });
    });
  }

  /** Unsent invites that haven't exhausted their retries, oldest first. */
  listPendingInvites(limit: number, maxAttempts: number) {
    return this.prisma.memberInviteOutbox.findMany({
      where: { sentAt: null, attempts: { lt: maxAttempts }, token: { not: null } },
      orderBy: { createdAt: 'asc' },
      take: limit,
      select: {
        id: true,
        email: true,
        fullName: true,
        token: true,
        gym: { select: { name: true, code: true, profile: { select: { logoUrl: true, primaryColor: true } } } },
      },
    });
  }

  /** Still waiting to be sent (re-checked after claiming, in case another run sent it meanwhile). */
  async isInvitePending(id: string): Promise<boolean> {
    const row = await this.prisma.memberInviteOutbox.findFirst({ where: { id, sentAt: null, token: { not: null } }, select: { id: true } });
    return row !== null;
  }

  /** The raw link is only kept until the email goes out. */
  markInviteSent(id: string) {
    return this.prisma.memberInviteOutbox.update({ where: { id }, data: { sentAt: new Date(), token: null } });
  }

  markInviteFailed(id: string) {
    return this.prisma.memberInviteOutbox.update({ where: { id }, data: { attempts: { increment: 1 } } });
  }

  /**
   * Saves the push token for (userId, gymId). A token is one device, so if it was registered to someone
   * else (another person signed in on that device) it moves to this caller. Returns who had it before.
   */
  async upsertDeviceToken(
    userId: string,
    gymId: string,
    token: string,
    platform: string,
  ): Promise<{ id: string; previousUserId: string | null; previousGymId: string | null }> {
    return this.prisma.$transaction(async (tx) => {
      const previous = await tx.deviceToken.findUnique({ where: { token }, select: { userId: true, gymId: true } });
      const saved = await tx.deviceToken.upsert({
        where: { token },
        create: { userId, gymId, token, platform },
        update: { userId, gymId, platform, updatedAt: new Date() },
        select: { id: true },
      });
      return { id: saved.id, previousUserId: previous?.userId ?? null, previousGymId: previous?.gymId ?? null };
    });
  }

  /** Deletes the push token only if it belongs to `userId`. Returns how many rows went (0 or 1). */
  async deleteDeviceToken(userId: string, token: string): Promise<number> {
    const { count } = await this.prisma.deviceToken.deleteMany({ where: { token, userId } });
    return count;
  }
}
