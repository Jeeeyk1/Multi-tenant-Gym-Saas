import { Injectable } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../../../common/prisma/prisma.service';
import { ConversationType, SubscriptionStatus } from '../../../../common/enums';
import { DEFAULT_CHANNEL_NAME } from '../../../chat/domain/channel-rules';
import { scheduleTimeFromDate, scheduleTimeToDate } from '../../domain/schedule-time';

/** Plan default (plans.max_gyms) for an organisation without a subscription. */
const DEFAULT_MAX_GYMS = 1;


// 0 = Sunday … 6 = Saturday (matches JS Date.getDay())
const DEFAULT_SCHEDULES = [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
  dayOfWeek,
  openTime: scheduleTimeToDate('06:00'),
  closeTime: scheduleTimeToDate('22:00'),
  isClosed: false,
}));

@Injectable()
export class GymRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** What the branded login page shows for a gym code: name and branding only. */
  findBrandingByCode(code: string) {
    return this.prisma.gym.findUnique({
      where: { code: code.toUpperCase() },
      select: {
        name: true,
        code: true,
        profile: { select: { logoUrl: true, primaryColor: true, secondaryColor: true } },
      },
    });
  }

  /** The gym with its profile and schedules; opening and closing times come back as "HH:MM". */
  async findById(gymId: string) {
    const gym = await this.prisma.gym.findUnique({
      where: { id: gymId },
      select: {
        id: true,
        name: true,
        code: true,
        status: true,
        timezone: true,
        address: true,
        city: true,
        country: true,
        is247: true,
        autoCheckoutHours: true,
        autoSuspendMonths: true,
        organizationId: true,
        createdAt: true,
        profile: {
          select: {
            description: true,
            logoUrl: true,
            coverPhotoUrl: true,
            contactEmail: true,
            contactPhone: true,
            facebookUrl: true,
            instagramUrl: true,
            primaryColor: true,
            secondaryColor: true,
            accentColor: true,
          },
        },
        schedules: {
          select: {
            dayOfWeek: true,
            openTime: true,
            closeTime: true,
            isClosed: true,
          },
          orderBy: { dayOfWeek: 'asc' },
        },
      },
    });
    if (!gym) return null;
    return {
      ...gym,
      schedules: gym.schedules.map((schedule) => ({
        ...schedule,
        openTime: scheduleTimeFromDate(schedule.openTime),
        closeTime: scheduleTimeFromDate(schedule.closeTime),
      })),
    };
  }

  /**
   * Checks whether a given gym code is already in use.
   */
  async isCodeTaken(code: string): Promise<boolean> {
    const count = await this.prisma.gym.count({ where: { code } });
    return count > 0;
  }

  /**
   * Creates a gym and all required auto-records in a single transaction:
   * - gym
   * - gym_profile
   * - 7 gym_schedule rows (Mon–Sun defaults)
   * - community conversation
   */
  /**
   * How many gyms the organisation's plan allows: the plan of its newest subscription that isn't
   * cancelled, or the plan default (1) when it has none.
   */
  async findMaxGyms(organizationId: string): Promise<number> {
    const subscription = await this.prisma.subscription.findFirst({
      where: { organizationId, status: { not: SubscriptionStatus.CANCELLED } },
      orderBy: { createdAt: 'desc' },
      select: { plan: { select: { maxGyms: true } } },
    });
    return subscription?.plan.maxGyms ?? DEFAULT_MAX_GYMS;
  }

  /**
   * Creates the gym with its profile, schedules and General channel. Returns null, creating nothing,
   * when the organisation already has `maxGyms` gyms. The count runs under a per-organisation lock,
   * so two requests at once can't both create the last allowed gym.
   */
  async createWithDefaults(input: {
    organizationId: string;
    name: string;
    code: string;
    timezone?: string;
    address?: string;
    city?: string;
    country?: string;
    maxGyms: number;
  }) {
    const checkinQrToken = randomBytes(24).toString('hex');

    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`create-gym:${input.organizationId}`}))`;
      const existing = await tx.gym.count({ where: { organizationId: input.organizationId } });
      if (existing >= input.maxGyms) return null;

      const gym = await tx.gym.create({
        data: {
          organizationId: input.organizationId,
          name: input.name,
          code: input.code,
          timezone: input.timezone ?? 'Asia/Manila',
          address: input.address,
          city: input.city,
          country: input.country ?? 'Philippines',
          checkinQrToken,
        },
        select: { id: true, name: true, code: true, organizationId: true },
      });

      await tx.gymProfile.create({
        data: { gymId: gym.id },
      });

      await tx.gymSchedule.createMany({
        data: DEFAULT_SCHEDULES.map((s) => ({ gymId: gym.id, ...s })),
      });

      await tx.conversation.create({
        data: {
          gymId: gym.id,
          type: ConversationType.COMMUNITY,
          name: DEFAULT_CHANNEL_NAME,
          isDefault: true,
        },
      });

      return gym;
    });
  }

  async updateProfile(
    gymId: string,
    data: {
      description?: string | null;
      logoUrl?: string | null;
      coverPhotoUrl?: string | null;
      contactEmail?: string | null;
      contactPhone?: string | null;
      facebookUrl?: string | null;
      instagramUrl?: string | null;
      primaryColor?: string;
      secondaryColor?: string;
      accentColor?: string;
    },
  ) {
    return this.prisma.gymProfile.upsert({
      where: { gymId },
      create: { gymId, ...data },
      update: { ...data, updatedAt: new Date() },
      select: {
        gymId: true,
        description: true,
        logoUrl: true,
        coverPhotoUrl: true,
        contactEmail: true,
        contactPhone: true,
        facebookUrl: true,
        instagramUrl: true,
        primaryColor: true,
        secondaryColor: true,
        accentColor: true,
      },
    });
  }

  async updateSchedules(
    gymId: string,
    schedules: Array<{
      dayOfWeek: number;
      openTime?: string | null;
      closeTime?: string | null;
      isClosed: boolean;
    }>,
  ) {
    // Upsert each schedule row individually — createMany with update is not supported
    // in all Prisma versions; upsert is safer here.
    await this.prisma.$transaction(
      schedules.map((s) => {
        const openTime = s.openTime ? scheduleTimeToDate(s.openTime) : null;
        const closeTime = s.closeTime ? scheduleTimeToDate(s.closeTime) : null;
        return this.prisma.gymSchedule.upsert({
          where: { gymId_dayOfWeek: { gymId, dayOfWeek: s.dayOfWeek } },
          create: { gymId, dayOfWeek: s.dayOfWeek, openTime, closeTime, isClosed: s.isClosed },
          update: { openTime, closeTime, isClosed: s.isClosed },
        });
      }),
    );
  }
}
