import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { firstOfMonth, localDate, startOfLocalDayUtc } from '../../../../common/time/local-date';
import { DEFAULT_TIME_ZONE } from '../../../../common/time/time-zone';
import { AdminRepository } from '../../infrastructure/persistence/admin.repository';
import { BillingRepository } from '../../../billing/infrastructure/persistence/billing.repository';

export interface PlatformStats {
  totalGyms: number;
  totalMembers: number;
  checkInsToday: number;
  activeGyms: number;
  totalUsers: number;
  mrr: number;
  revenueThisMonth: number;
}

/**
 * Platform totals for the admin console. Revenue this month spans every organization, so it has no gym of its own:
 * it uses the platform's business zone (PLATFORM_TIMEZONE, default Asia/Manila, where the platform bills). Check-ins
 * today are counted against each gym's own day (AdminRepository.getPlatformStats).
 */
@Injectable()
export class GetPlatformStatsUseCase {
  private readonly platformTimeZone: string;

  constructor(
    private readonly repo: AdminRepository,
    private readonly billing: BillingRepository,
    config: ConfigService,
  ) {
    // Checked at startup (app.module.ts validation schema).
    this.platformTimeZone = config.get<string>('PLATFORM_TIMEZONE', DEFAULT_TIME_ZONE);
  }

  async execute(now: Date = new Date()): Promise<PlatformStats> {
    const monthStart = startOfLocalDayUtc(firstOfMonth(localDate(now, this.platformTimeZone)), this.platformTimeZone);
    const [[totalGyms, totalMembers, checkInsToday, activeGyms, totalUsers], revenue] = await Promise.all([
      this.repo.getPlatformStats(),
      this.billing.getRevenueStats(monthStart),
    ]);
    return { totalGyms, totalMembers, checkInsToday, activeGyms, totalUsers, ...revenue };
  }
}
