import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../common/prisma/prisma.service';
import { literalLikeText } from '../../../../common/prisma/like-pattern';

export interface CheckinHistoryFilters {
  search?: string;
  /** Only check-ins at or after this instant. */
  since?: Date;
  /** Only this member's check-ins. Looked up with the gym, so another gym's member matches nothing. */
  memberId?: string;
  /** Also match membership number (callers with members.details). */
  matchDetails?: boolean;
}

@Injectable()
export class CheckInsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findGymForCheckin(gymId: string) {
    return this.prisma.gym.findUnique({
      where: { id: gymId },
      select: {
        id: true,
        status: true,
        timezone: true,
        is247: true,
        autoCheckoutHours: true,
        checkinQrToken: true,
        schedules: {
          select: { dayOfWeek: true, isClosed: true, openTime: true, closeTime: true },
        },
      },
    });
  }

  findMemberForCheckin(memberId: string, gymId: string) {
    return this.prisma.gymMember.findFirst({
      where: { id: memberId, gymId },
      select: { id: true, gymId: true, status: true, expiryDate: true },
    });
  }

  findMemberByUserId(userId: string, gymId: string) {
    return this.prisma.gymMember.findUnique({
      where: { gymId_userId: { gymId, userId } },
      select: { id: true, gymId: true, status: true, expiryDate: true },
    });
  }

  findMemberByQrToken(qrCodeToken: string, gymId: string) {
    return this.prisma.gymMember.findFirst({
      where: { qrCodeToken, gymId },
      select: { id: true, gymId: true, status: true, expiryDate: true },
    });
  }

  async getGymTimezone(gymId: string): Promise<string> {
    const gym = await this.prisma.gym.findUnique({ where: { id: gymId }, select: { timezone: true } });
    return gym?.timezone ?? 'UTC';
  }

  /** Every check-in time for one member, newest first (streaks need the full run of days). */
  async listCheckinTimestamps(memberId: string): Promise<Date[]> {
    const rows = await this.prisma.checkIn.findMany({
      where: { memberId },
      select: { checkedInAt: true },
      orderBy: { checkedInAt: 'desc' },
    });
    return rows.map((r) => r.checkedInAt);
  }

  findActiveCheckin(memberId: string) {
    return this.prisma.checkIn.findFirst({
      where: { memberId, checkedOutAt: null },
      select: { id: true, checkedInAt: true },
    });
  }

  findCheckinById(checkinId: string, gymId: string) {
    return this.prisma.checkIn.findFirst({
      where: { id: checkinId, gymId },
      select: {
        id: true,
        memberId: true,
        gymId: true,
        method: true,
        checkedInAt: true,
        checkedOutAt: true,
        isOutOfHours: true,
        isAutoCheckout: true,
      },
    });
  }

  /**
   * Null when the member already has an active check-in: ux_check_ins_member_active refused it,
   * which happens when two check-ins for one member race past the use case's check.
   */
  async createCheckin(data: {
    memberId: string;
    gymId: string;
    method: string;
    processedBy: string | null;
    isOutOfHours: boolean;
  }) {
    try {
      return await this.prisma.checkIn.create({
        data,
        select: {
          id: true,
          memberId: true,
          gymId: true,
          method: true,
          processedBy: true,
          checkedInAt: true,
          isOutOfHours: true,
          isAutoCheckout: true,
        },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') return null;
      throw err;
    }
  }

  async closeCheckin(checkinId: string, isAutoCheckout: boolean) {
    return this.prisma.checkIn.update({
      where: { id: checkinId },
      data: { checkedOutAt: new Date(), isAutoCheckout },
      select: { id: true, checkedOutAt: true, isAutoCheckout: true },
    });
  }

  listActiveCheckins(gymId: string) {
    return this.prisma.checkIn.findMany({
      where: { gymId, checkedOutAt: null },
      select: {
        id: true,
        method: true,
        checkedInAt: true,
        isOutOfHours: true,
        member: {
          select: {
            id: true,
            membershipNumber: true,
            privacy: { select: { hideCheckinVisibility: true } },
            user: { select: { id: true, fullName: true } },
          },
        },
      },
      orderBy: { checkedInAt: 'asc' },
    });
  }

  /** Shared where-clause for the staff check-in history and its count. */
  private historyWhere(gymId: string, filters: CheckinHistoryFilters = {}): Prisma.CheckInWhereInput {
    const { since, memberId, matchDetails } = filters;
    const search = filters.search ? literalLikeText(filters.search) : undefined;
    return {
      gymId,
      ...(memberId && { memberId }),
      ...(since && { checkedInAt: { gte: since } }),
      ...(search && {
        member: {
          OR: [
            { user: { fullName: { contains: search, mode: 'insensitive' } } },
            ...(matchDetails ? [{ membershipNumber: { contains: search, mode: 'insensitive' as const } }] : []),
          ],
        },
      }),
    };
  }

  listCheckinHistory(gymId: string, skip: number, take: number, filters: CheckinHistoryFilters = {}) {
    return this.prisma.checkIn.findMany({
      where: this.historyWhere(gymId, filters),
      skip,
      take,
      select: {
        id: true,
        method: true,
        checkedInAt: true,
        checkedOutAt: true,
        isOutOfHours: true,
        isAutoCheckout: true,
        member: {
          select: {
            id: true,
            membershipNumber: true,
            user: { select: { id: true, fullName: true } },
          },
        },
      },
      orderBy: { checkedInAt: 'desc' },
    });
  }

  countCheckins(gymId: string) {
    return this.prisma.checkIn.count({ where: { gymId } });
  }

  countCheckinHistory(gymId: string, filters: CheckinHistoryFilters = {}) {
    return this.prisma.checkIn.count({ where: this.historyWhere(gymId, filters) });
  }

  listCheckinsByUserId(gymId: string, userId: string, limit: number) {
    return this.prisma.checkIn.findMany({
      where: { gymId, member: { userId } },
      take: limit,
      select: {
        id: true,
        method: true,
        checkedInAt: true,
        checkedOutAt: true,
        isOutOfHours: true,
        isAutoCheckout: true,
      },
      orderBy: { checkedInAt: 'desc' },
    });
  }
}
