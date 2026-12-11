import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../common/prisma/prisma.service';
import { StaffInvitationStatus } from '../../../../common/enums';
import { inviteExpiresAt } from '../../../../common/auth/invite-expiry';
import { issueOneTimeToken } from '../../../../common/auth/token-hash';

const isUniqueViolation = (err: unknown) =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';

/** What the gym sees of an open invitation: only what the inviter typed. */
const INVITATION_LIST_SELECT = {
  id: true,
  email: true,
  fullName: true,
  phone: true,
  role: true,
  expiresAt: true,
  createdAt: true,
} satisfies Prisma.StaffInvitationSelect;

export type StaffInvitationRow = Prisma.StaffInvitationGetPayload<{ select: typeof INVITATION_LIST_SELECT }>;

export interface AcceptInvitationInput {
  invitationId: string;
  tokenHash: string;
  gymId: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: string | null;
  /** The account with the invited email, or null to create one. */
  existingUserId: string | null;
  /** Set only when the account has no password yet (or is new). Never replaces an existing password. */
  passwordHash?: string;
}

export type AcceptInvitationResult =
  | { outcome: 'ACCEPTED'; userId: string; staffId: string }
  /** The invitation was used, cancelled or ran out between the lookup and the claim. */
  | { outcome: 'NOT_CLAIMED' }
  /** This person's staff access at the gym was turned off; an invitation doesn't turn it back on. */
  | { outcome: 'STAFF_INACTIVE' }
  /** Someone signed up or set a password with this email in the meantime. */
  | { outcome: 'ACCOUNT_CHANGED' };

class AcceptAborted extends Error {
  constructor(readonly outcome: 'STAFF_INACTIVE' | 'ACCOUNT_CHANGED') {
    super(outcome);
  }
}

@Injectable()
export class StaffInvitationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** This gym's staff record for the account with `email`, if any. Only ever about the caller's own gym. */
  findStaffAtGymByEmail(gymId: string, email: string) {
    return this.prisma.gymStaff.findFirst({
      where: { gymId, user: { email } },
      select: { id: true, isActive: true },
    });
  }

  findOpenInvitation(gymId: string, email: string) {
    return this.prisma.staffInvitation.findFirst({
      where: { gymId, email, status: StaffInvitationStatus.PENDING },
      select: { id: true, expiresAt: true },
    });
  }

  /**
   * Creates a pending invitation and returns its raw token (only the hash is stored). An open invitation for
   * the same gym and email that has already run out is closed as EXPIRED first. Returns null when another
   * open invitation exists (the partial unique index decides, so two concurrent invites can't both win).
   */
  async create(input: {
    gymId: string;
    email: string;
    fullName: string;
    phone?: string;
    role?: string;
    invitedBy: string;
  }): Promise<{ id: string; expiresAt: Date; token: string } | null> {
    const token = issueOneTimeToken();
    const now = new Date();
    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.staffInvitation.updateMany({
          where: { gymId: input.gymId, email: input.email, status: StaffInvitationStatus.PENDING, expiresAt: { lte: now } },
          data: { status: StaffInvitationStatus.EXPIRED, closedAt: now, updatedAt: now },
        });
        const created = await tx.staffInvitation.create({
          data: {
            gymId: input.gymId,
            email: input.email,
            fullName: input.fullName,
            phone: input.phone ?? null,
            role: input.role ?? null,
            tokenHash: token.hash,
            expiresAt: inviteExpiresAt(now),
            invitedBy: input.invitedBy,
          },
          select: { id: true, expiresAt: true },
        });
        return { ...created, token: token.raw };
      });
    } catch (err) {
      if (isUniqueViolation(err)) return null;
      throw err;
    }
  }

  /** The gym's open invitations (expired ones included, so the owner can resend them), oldest first. */
  listOpen(gymId: string): Promise<StaffInvitationRow[]> {
    return this.prisma.staffInvitation.findMany({
      where: { gymId, status: StaffInvitationStatus.PENDING },
      select: INVITATION_LIST_SELECT,
      orderBy: { createdAt: 'asc' },
    });
  }

  findOpenInGym(invitationId: string, gymId: string) {
    return this.prisma.staffInvitation.findFirst({
      where: { id: invitationId, gymId, status: StaffInvitationStatus.PENDING },
      select: { id: true, email: true, fullName: true, role: true },
    });
  }

  /** Closes an open invitation. False when it was no longer open (accepted or cancelled meanwhile). */
  async cancel(invitationId: string, gymId: string): Promise<boolean> {
    const now = new Date();
    const { count } = await this.prisma.staffInvitation.updateMany({
      where: { id: invitationId, gymId, status: StaffInvitationStatus.PENDING },
      data: { status: StaffInvitationStatus.CANCELLED, closedAt: now, updatedAt: now },
    });
    return count === 1;
  }

  /**
   * Gives an open invitation a new token and a new expiry; the earlier link stops working.
   * Null when it was no longer open.
   */
  async reissueToken(invitationId: string, gymId: string): Promise<{ token: string; expiresAt: Date } | null> {
    const token = issueOneTimeToken();
    const now = new Date();
    const expiresAt = inviteExpiresAt(now);
    const { count } = await this.prisma.staffInvitation.updateMany({
      where: { id: invitationId, gymId, status: StaffInvitationStatus.PENDING },
      data: { tokenHash: token.hash, expiresAt, updatedAt: now },
    });
    return count === 1 ? { token: token.raw, expiresAt } : null;
  }

  findByTokenHash(tokenHash: string) {
    return this.prisma.staffInvitation.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        gymId: true,
        email: true,
        fullName: true,
        phone: true,
        role: true,
        status: true,
        expiresAt: true,
        gym: { select: { name: true, code: true } },
      },
    });
  }

  /** `hasPassword` says whether the account can already sign in, without passing the hash around. */
  async findAccountByEmail(email: string) {
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, isActive: true, deletedAt: true, passwordHash: true },
    });
    if (!user) return null;
    const { passwordHash, ...rest } = user;
    return { ...rest, hasPassword: passwordHash !== null };
  }

  /**
   * Accepts in one transaction: claims the invitation (only while it is open, unexpired and still has this
   * token, so a link works once), creates the account when there is none or sets the first password,
   * then creates the gym_staff record with the invited role.
   */
  async accept(input: AcceptInvitationInput): Promise<AcceptInvitationResult> {
    const now = new Date();
    try {
      return await this.prisma.$transaction(async (tx) => {
        const claimed = await tx.staffInvitation.updateMany({
          where: {
            id: input.invitationId,
            tokenHash: input.tokenHash,
            status: StaffInvitationStatus.PENDING,
            expiresAt: { gt: now },
          },
          data: { status: StaffInvitationStatus.ACCEPTED, closedAt: now, updatedAt: now },
        });
        if (claimed.count === 0) return { outcome: 'NOT_CLAIMED' as const };

        const userId = await this.resolveAccount(tx, input, now);

        const existingStaff = await tx.gymStaff.findUnique({
          where: { gymId_userId: { gymId: input.gymId, userId } },
          select: { id: true, isActive: true },
        });
        if (existingStaff && !existingStaff.isActive) throw new AcceptAborted('STAFF_INACTIVE');
        const staffId =
          existingStaff?.id ??
          (await tx.gymStaff.create({ data: { gymId: input.gymId, userId }, select: { id: true } })).id;

        if (input.role) {
          const role = await tx.role.findUniqueOrThrow({ where: { name: input.role }, select: { id: true } });
          await tx.gymStaffRole.upsert({
            where: { gymStaffId_roleId: { gymStaffId: staffId, roleId: role.id } },
            create: { gymStaffId: staffId, roleId: role.id },
            update: {},
          });
        }

        await tx.staffInvitation.update({ where: { id: input.invitationId }, data: { acceptedUserId: userId } });
        return { outcome: 'ACCEPTED' as const, userId, staffId };
      });
    } catch (err) {
      if (err instanceof AcceptAborted) return { outcome: err.outcome };
      // A concurrent sign-up took the email between our lookup and the insert.
      if (isUniqueViolation(err)) return { outcome: 'ACCOUNT_CHANGED' };
      throw err;
    }
  }

  private async resolveAccount(tx: Prisma.TransactionClient, input: AcceptInvitationInput, now: Date): Promise<string> {
    if (!input.existingUserId) {
      if (!input.passwordHash) throw new AcceptAborted('ACCOUNT_CHANGED');
      const user = await tx.user.create({
        data: {
          email: input.email,
          fullName: input.fullName,
          phone: input.phone,
          passwordHash: input.passwordHash,
          emailVerifiedAt: now,
        },
        select: { id: true },
      });
      return user.id;
    }

    if (input.passwordHash) {
      // Only while the account still has no password: never replaces one set in the meantime.
      const updated = await tx.user.updateMany({
        where: { id: input.existingUserId, passwordHash: null },
        data: { passwordHash: input.passwordHash, emailVerifiedAt: now, updatedAt: now },
      });
      if (updated.count === 0) throw new AcceptAborted('ACCOUNT_CHANGED');
    } else {
      // The link proved the person reads this inbox.
      await tx.user.updateMany({
        where: { id: input.existingUserId, emailVerifiedAt: null },
        data: { emailVerifiedAt: now, updatedAt: now },
      });
    }
    return input.existingUserId;
  }
}
