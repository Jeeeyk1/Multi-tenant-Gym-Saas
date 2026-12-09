import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../common/prisma/prisma.service';
import { ConversationType, JoinRequestStatus } from '../../../../common/enums';

const CHANNEL_SELECT = {
  id: true,
  name: true,
  description: true,
  isDefault: true,
  requiresApproval: true,
  archivedAt: true,
  createdAt: true,
} as const;

export type ChannelRow = Prisma.ConversationGetPayload<{ select: typeof CHANNEL_SELECT }>;

const isUniqueViolation = (err: unknown) => err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';

/** Community channels (COMMUNITY conversations), their members and join requests. Every lookup is scoped by gym. */
@Injectable()
export class ChannelsRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** The gym's channels, General first, then by name. */
  listChannels(gymId: string, opts: { archived: boolean }): Promise<ChannelRow[]> {
    return this.prisma.conversation.findMany({
      where: { gymId, type: ConversationType.COMMUNITY, archivedAt: opts.archived ? { not: null } : null },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
      select: CHANNEL_SELECT,
    });
  }

  countActiveChannels(gymId: string): Promise<number> {
    return this.prisma.conversation.count({ where: { gymId, type: ConversationType.COMMUNITY, archivedAt: null } });
  }

  findChannel(channelId: string, gymId: string): Promise<ChannelRow | null> {
    return this.prisma.conversation.findFirst({
      where: { id: channelId, gymId, type: ConversationType.COMMUNITY },
      select: CHANNEL_SELECT,
    });
  }

  /** A channel in this gym with this name, ignoring case (archived ones too, so restoring can't clash). */
  findChannelByName(gymId: string, name: string, exceptId?: string): Promise<{ id: string } | null> {
    return this.prisma.conversation.findFirst({
      where: {
        gymId,
        type: ConversationType.COMMUNITY,
        name: { equals: name, mode: 'insensitive' },
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
      select: { id: true },
    });
  }

  /** Null when the name was taken in the meantime (unique index). */
  async createChannel(input: {
    gymId: string;
    name: string;
    description: string | null;
    requiresApproval: boolean;
    createdBy: string;
  }): Promise<ChannelRow | null> {
    try {
      return await this.prisma.conversation.create({
        data: { ...input, type: ConversationType.COMMUNITY, isDefault: false },
        select: CHANNEL_SELECT,
      });
    } catch (err) {
      if (isUniqueViolation(err)) return null;
      throw err;
    }
  }

  /**
   * Null when the new name was taken in the meantime. With `admitPendingBy`, everyone waiting is let in, in the same
   * transaction (approval was switched off, so their requests are approved by that person).
   */
  /**
   * Saves the changes. With `admitPendingBy` (approval switched off) everyone waiting is approved and joins,
   * in the same transaction; their user ids come back so they can be told. Null on a duplicate name.
   */
  async updateChannel(
    channelId: string,
    data: { name?: string; description?: string | null; requiresApproval?: boolean },
    admitPendingBy?: string,
  ): Promise<{ channel: ChannelRow; admittedUserIds: string[] } | null> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const channel = await tx.conversation.update({
          where: { id: channelId },
          data: { ...data, updatedAt: new Date() },
          select: CHANNEL_SELECT,
        });
        if (!admitPendingBy) return { channel, admittedUserIds: [] };
        const pending = await tx.conversationJoinRequest.findMany({
          where: { conversationId: channelId, status: JoinRequestStatus.PENDING },
          select: { userId: true },
        });
        const admittedUserIds = pending.map((p) => p.userId);
        if (admittedUserIds.length === 0) return { channel, admittedUserIds };
        // Only the requests read above: one made in between is left pending rather than approved without a membership.
        await tx.conversationJoinRequest.updateMany({
          where: { conversationId: channelId, status: JoinRequestStatus.PENDING, userId: { in: admittedUserIds } },
          data: { status: JoinRequestStatus.APPROVED, decidedBy: admitPendingBy, decidedAt: new Date() },
        });
        await tx.conversationMember.createMany({
          data: admittedUserIds.map((userId) => ({ conversationId: channelId, userId })),
          skipDuplicates: true,
        });
        return { channel, admittedUserIds };
      });
    } catch (err) {
      if (isUniqueViolation(err)) return null;
      throw err;
    }
  }

  setArchivedAt(channelId: string, archivedAt: Date | null): Promise<ChannelRow> {
    return this.prisma.conversation.update({
      where: { id: channelId },
      data: { archivedAt, updatedAt: new Date() },
      select: CHANNEL_SELECT,
    });
  }

  // ── Members ────────────────────────────────────────────────────────────────

  /** How many people are in each channel. */
  async memberCounts(channelIds: string[]): Promise<Map<string, number>> {
    if (channelIds.length === 0) return new Map();
    const groups = await this.prisma.conversationMember.groupBy({
      by: ['conversationId'],
      where: { conversationId: { in: channelIds } },
      _count: { _all: true },
    });
    return new Map(groups.map((group) => [group.conversationId, group._count._all]));
  }

  /** The caller's membership in each of these channels they're in. */
  async memberships(userId: string, channelIds: string[]): Promise<Map<string, { lastReadAt: Date }>> {
    if (channelIds.length === 0) return new Map();
    const rows = await this.prisma.conversationMember.findMany({
      where: { userId, conversationId: { in: channelIds } },
      select: { conversationId: true, lastReadAt: true },
    });
    return new Map(rows.map((row) => [row.conversationId, { lastReadAt: row.lastReadAt }]));
  }

  /**
   * Unread messages per channel the caller is in: sent by someone else after their last read, not deleted, and not
   * from someone they blocked (those are left out of the history too).
   */
  async unreadCounts(gymId: string, userId: string): Promise<Map<string, number>> {
    const rows = await this.prisma.$queryRaw<{ conversation_id: string; unread: number }[]>`
      SELECT cm.conversation_id, COUNT(m.id)::int AS unread
      FROM conversation_members cm
      JOIN conversations c ON c.id = cm.conversation_id AND c.gym_id = ${gymId}::uuid AND c.type = ${ConversationType.COMMUNITY}
      JOIN messages m ON m.conversation_id = cm.conversation_id
        AND m.sent_at > cm.last_read_at
        AND m.sender_id <> cm.user_id
        AND m.is_deleted = false
        AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE b.blocker_user_id = cm.user_id AND b.blocked_user_id = m.sender_id)
      WHERE cm.user_id = ${userId}::uuid
      GROUP BY cm.conversation_id`;
    return new Map(rows.map((row) => [row.conversation_id, row.unread]));
  }

  isMember(channelId: string, userId: string): Promise<boolean> {
    return this.prisma.conversationMember.count({ where: { conversationId: channelId, userId } }).then((count) => count > 0);
  }

  async addMember(channelId: string, userId: string): Promise<void> {
    await this.prisma.conversationMember.upsert({
      where: { conversationId_userId: { conversationId: channelId, userId } },
      create: { conversationId: channelId, userId },
      update: {},
    });
  }

  async removeMember(channelId: string, userId: string): Promise<void> {
    await this.prisma.conversationMember.deleteMany({ where: { conversationId: channelId, userId } });
  }

  // ── Join requests ──────────────────────────────────────────────────────────

  /** The caller's latest request per channel in this gym (to show "Requested" or "Declined"). */
  async latestRequests(gymId: string, userId: string) {
    const rows = await this.prisma.conversationJoinRequest.findMany({
      where: { gymId, userId },
      orderBy: [{ conversationId: 'asc' }, { createdAt: 'desc' }],
      distinct: ['conversationId'],
      select: { id: true, conversationId: true, status: true, createdAt: true, decidedAt: true },
    });
    return new Map(rows.map((row) => [row.conversationId, row]));
  }

  findPendingRequest(channelId: string, userId: string) {
    return this.prisma.conversationJoinRequest.findFirst({
      where: { conversationId: channelId, userId, status: JoinRequestStatus.PENDING },
      select: { id: true, status: true, createdAt: true, decidedAt: true },
    });
  }

  /** Creates a pending request, or returns the one already waiting (unique pending index). */
  async createRequest(input: { gymId: string; channelId: string; userId: string }) {
    const select = { id: true, status: true, createdAt: true, decidedAt: true } as const;
    try {
      return await this.prisma.conversationJoinRequest.create({
        data: { gymId: input.gymId, conversationId: input.channelId, userId: input.userId },
        select,
      });
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
      return this.prisma.conversationJoinRequest.findFirstOrThrow({
        where: { conversationId: input.channelId, userId: input.userId, status: JoinRequestStatus.PENDING },
        select,
      });
    }
  }

  /** Removes the caller's pending request. Returns whether there was one. */
  async cancelPendingRequest(channelId: string, userId: string): Promise<boolean> {
    const { count } = await this.prisma.conversationJoinRequest.deleteMany({
      where: { conversationId: channelId, userId, status: JoinRequestStatus.PENDING },
    });
    return count > 0;
  }

  /** One page of the gym's pending requests, oldest first, with the total. */
  async pendingRequests(gymId: string, page: { skip: number; take: number; channelId?: string }) {
    const where = {
      gymId,
      status: JoinRequestStatus.PENDING,
      conversation: { archivedAt: null },
      ...(page.channelId ? { conversationId: page.channelId } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.conversationJoinRequest.findMany({
        where,
        orderBy: { createdAt: 'asc' },
        skip: page.skip,
        take: page.take,
        select: {
          id: true,
          createdAt: true,
          user: { select: { id: true, fullName: true } },
          conversation: { select: { id: true, name: true } },
        },
      }),
      this.prisma.conversationJoinRequest.count({ where }),
    ]);
    return { rows, total };
  }

  /** A request in this gym, looked up with the gym so other gyms' ids aren't found. */
  findRequest(requestId: string, gymId: string) {
    return this.prisma.conversationJoinRequest.findFirst({
      where: { id: requestId, gymId },
      select: {
        id: true,
        conversationId: true,
        userId: true,
        status: true,
        conversation: { select: { archivedAt: true, name: true } },
      },
    });
  }

  /**
   * Where to send a push to this person: their devices registered at this gym (or before tokens
   * recorded a gym), and the gym's name for the title.
   */
  async findPushTargets(userId: string, gymId: string): Promise<{ gymName: string; tokens: string[] }> {
    const [gym, devices] = await Promise.all([
      this.prisma.gym.findUnique({ where: { id: gymId }, select: { name: true } }),
      this.prisma.deviceToken.findMany({
        where: { userId, OR: [{ gymId }, { gymId: null }] },
        select: { token: true },
      }),
    ]);
    return { gymName: gym?.name ?? '', tokens: devices.map((d) => d.token) };
  }

  /**
   * Approves a pending request and adds the person to the channel together. Returns false when the request was
   * no longer pending (decided or cancelled in the meantime).
   */
  approveRequest(request: { id: string; conversationId: string; userId: string }, decidedBy: string): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.conversationJoinRequest.updateMany({
        where: { id: request.id, status: JoinRequestStatus.PENDING },
        data: { status: JoinRequestStatus.APPROVED, decidedBy, decidedAt: new Date() },
      });
      if (count === 0) return false;
      await tx.conversationMember.upsert({
        where: { conversationId_userId: { conversationId: request.conversationId, userId: request.userId } },
        create: { conversationId: request.conversationId, userId: request.userId },
        update: {},
      });
      return true;
    });
  }

  /** Returns false when the request was no longer pending. */
  async declineRequest(requestId: string, decidedBy: string): Promise<boolean> {
    const { count } = await this.prisma.conversationJoinRequest.updateMany({
      where: { id: requestId, status: JoinRequestStatus.PENDING },
      data: { status: JoinRequestStatus.DECLINED, decidedBy, decidedAt: new Date() },
    });
    return count > 0;
  }
}
