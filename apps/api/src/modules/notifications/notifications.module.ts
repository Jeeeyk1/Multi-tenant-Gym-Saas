import { Module } from '@nestjs/common';
import { NotificationsRepository } from './infrastructure/persistence/notifications.repository';
import { AttendanceReminderJob } from './jobs/attendance-reminder.job';
import { MembershipExpiryWarningJob } from './jobs/membership-expiry-warning.job';
import { CronLockService } from '../../cron/shared/cron-lock.service';

@Module({
  // CronLockService is stateless (it wraps the global RedisService), so providing it here
  // rather than importing CronModule keeps this module free of the cron jobs' dependencies.
  providers: [
    NotificationsRepository,
    CronLockService,
    AttendanceReminderJob,
    MembershipExpiryWarningJob,
  ],
})
export class NotificationsModule {}
