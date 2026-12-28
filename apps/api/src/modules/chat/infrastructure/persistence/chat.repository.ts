import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../common/prisma/prisma.service';
import { ConversationType, GymStatus } from '../../../../common/enums';
import { effectiveMemberStatus } from '../../../members/domain/membership-expiry';
import { gymSessionEnded } from '../../../../common/auth/member-session';
import type { GymAuthUser } from '../../../../common/types/auth.types';

const MESSAGE_SELECT = {
  id: true,
  conversationId: true,
  senderId: true,
  replyToId: true,
  type: true,
  content: true,
  metadata: true,
  isDeleted: true,
  isPinned: true,
  sentAt: true,
  editedAt: true,
  sender: { select: { id: true, fullName: true } },
  reactions: {
    select: { userId: true, emoji: true, reactedAt: true },
  },
  replyTo: {
    select: {
      id: true,
      senderId: true,
      content: true,
      isDeleted: true,
      sender: { select: { id: true, fullName: true } },
    },
  },
} as const;

@Injectable()
export class ChatRepository {
  constructor(private readonly prisma: PrismaService) {}

  findDefaultConversation(gymId: string) {
    return this.prisma.conversation.findFirst({
      where: { gymId, isDefault: true, type: ConversationType.COMMUNITY },
      select: { id: true, gymId: true, type: true, name: true, isDefault: true },
    });
  }

  findConversation(conversationId: string, gymId: string) {
    return this.prisma.conversation.findFirst({
      where: { id: conversationId, gymId },
      select: {
        id: true,
        gymId: true,
        type: true,
        name: true,
        isDefault: true,
        isAnnouncementOnly: true,
        requiresApproval: true,
        archivedAt: true,
      },
    });
  }

  findMembership(conversationId: string, userId: string) {
    return this.prisma.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId, userId } },
      select: { id: true, role: true, lastReadAt: true, isMuted: true },
    });
  }

  upsertMembership(conversationId: string, userId: string) {
    return this.prisma.conversationMember.upsert({
      where: { conversationId_userId: { conversationId, userId } },
      create: { conversationId, userId, role: 'MEMBER' },
      update: {},
      select: { id: true, role: true, lastReadAt: true, isMuted: true },
    });
  }

  /**
   * Whether the token may still use this gym's chat: an active gym, and the access the token was issued for still
   * exists (`gymSessionEnded`: active staff for a staff token, a membership that signs in for a member token, an
   * active user). Checked when a socket connects and again once it is in its rooms, because the access token can
   * outlive a suspension or removal by up to 15 minutes.
   */
  async hasGymAccess(user: GymAuthUser): Promise<boolean> {
    const [gym, ended] = await Promise.all([
      this.prisma.gym.findFirst({ where: { id: user.gymId, status: GymStatus.ACTIVE }, select: { id: true } }),
      gymSessionEnded(this.prisma, user),
    ]);
    return Boolean(gym) && !ended;
  }

  /**
   * The caller's membership status here right now (`effectiveMemberStatus`): EXPIRED once the expiry date has
   * passed in the gym's timezone, even before the nightly expiry job writes it. Null when they aren't a member.
   */
  async findGymMemberStatus(gymId: string, userId: string): Promise<{ status: string } | null> {
    const member = await this.prisma.gymMember.findFirst({
      where: { gymId, userId },
      select: { status: true, expiryDate: true, gym: { select: { timezone: true } } },
    });
    return member ? { status: effectiveMemberStatus(member, member.gym.timezone) } : null;
  }

  listMessages(conversationId: string, opts: { limit: number; before?: Date; excludeSenderIds?: string[] }) {
    return this.prisma.message.findMany({
      where: {
        conversationId,
        ...(opts.before ? { sentAt: { lt: opts.before } } : {}),
        ...(opts.excludeSenderIds?.length ? { senderId: { notIn: opts.excludeSenderIds } } : {}),
      },
      select: MESSAGE_SELECT,
      orderBy: { sentAt: 'desc' },
      take: opts.limit,
    });
  }

  createMessage(input: {
    conversationId: string;
    senderId: string;
    type: string;
    content: string;
    replyToId?: string;
  }) {
    return this.prisma.message.create({
      data: {
        conversationId: input.conversationId,
        senderId: input.senderId,
        type: input.type,
        content: input.content,
        replyToId: input.replyToId,
      },
      select: MESSAGE_SELECT,
    });
  }

  findMessageById(messageId: string, conversationId: string) {
    return this.prisma.message.findFirst({
      where: { id: messageId, conversationId },
      select: { id: true, conversationId: true, senderId: true, isDeleted: true },
    });
  }

  softDeleteMessage(messageId: string) {
    return this.prisma.message.update({
      where: { id: messageId },
      data: { isDeleted: true, content: null },
      select: { id: true, isDeleted: true },
    });
  }

  findReaction(messageId: string, userId: string, emoji: string) {
    return this.prisma.messageReaction.findUnique({
      where: { messageId_userId_emoji: { messageId, userId, emoji } },
      select: { id: true },
    });
  }

  countUserReactions(messageId: string, userId: string): Promise<number> {
    return this.prisma.messageReaction.count({ where: { messageId, userId } });
  }

  addReaction(messageId: string, userId: string, emoji: string) {
    return this.prisma.messageReaction.create({
      data: { messageId, userId, emoji },
      select: { id: true, userId: true, emoji: true, reactedAt: true },
    });
  }

  removeReaction(messageId: string, userId: string, emoji: string) {
    return this.prisma.messageReaction.delete({
      where: { messageId_userId_emoji: { messageId, userId, emoji } },
    });
  }

  markRead(conversationId: string, userId: string) {
    return this.prisma.conversationMember.update({
      where: { conversationId_userId: { conversationId, userId } },
      data: { lastReadAt: new Date() },
      select: { lastReadAt: true },
    });
  }
}
