/**
 * Cron expressions for scheduled jobs.
 * Change schedule here — not in the job class.
 */
export const CRON_SCHEDULE = {
  MEMBERSHIP_EXPIRY: '5 * * * *',       // Hourly at :05 — each gym's memberships expire just after its local midnight
  AUTO_SUSPEND: '0 2 * * *',             // Daily at 02:00 UTC
  AUTO_CHECKOUT: '*/15 * * * *',         // Every 15 minutes
  ANNOUNCEMENT_PUBLISHER: '*/5 * * * *', // Every 5 minutes
  LEADERBOARD_CYCLE: '0 3 * * *',        // Daily at 03:00 UTC — closes cycles older than 14 days
  RENEWAL_INVOICES: '0 4 * * *',         // Daily at 04:00 UTC — generate upcoming renewal invoices
  SUBSCRIPTION_PAST_DUE: '0 5 * * *',    // Daily at 05:00 UTC — ACTIVE → PAST_DUE past period end
  SUBSCRIPTION_SUSPEND: '0 6 * * *',     // Daily at 06:00 UTC — PAST_DUE → SUSPENDED past grace
  TRIAL_CONVERSION: '0 7 * * *',         // Daily at 07:00 UTC — lapsed TRIALING → invoice + PENDING_PAYMENT
  MEMBER_INVITE_SEND: '* * * * *',       // Every minute — drain the bulk-invite email outbox in batches
  AI_COACH_RETENTION: '30 3 * * *',      // Daily at 03:30 UTC — delete AI coach chats 90 days after their last message
  ATTENDANCE_REMINDER: '0 8 * * *',      // Daily at 08:00 MEMBER_PUSH_TIME_ZONE — push to members inactive for 3 days
  MEMBERSHIP_EXPIRY_WARNING: '0 9 * * *', // Daily at 09:00 MEMBER_PUSH_TIME_ZONE — push 5 days before a membership expires
} as const;

/**
 * Time zone of the member push jobs above (the other jobs run in UTC). Every gym is in the Philippines today, so
 * one zone is enough; per-gym times (gyms.timezone) would need a job that runs hourly and picks the gyms whose
 * local hour it is. 08:00 and 09:00 Manila are 00:00 and 01:00 UTC.
 * Membership dates don't depend on this zone: expiry compares with each gym's own date (`gyms.timezone`), and the
 * membership expiry job runs hourly so it picks each gym up just after its midnight.
 */
export const MEMBER_PUSH_TIME_ZONE = 'Asia/Manila';

export const CRON_LOCK_TTL = {
  MEMBERSHIP_EXPIRY: 300,      // 5 minutes
  AUTO_SUSPEND: 300,            // 5 minutes
  AUTO_CHECKOUT: 600,           // 10 minutes
  ANNOUNCEMENT_PUBLISHER: 120, // 2 minutes
  LEADERBOARD_CYCLE: 300,      // 5 minutes
  RENEWAL_INVOICES: 300,        // 5 minutes
  SUBSCRIPTION_PAST_DUE: 300,   // 5 minutes
  SUBSCRIPTION_SUSPEND: 300,    // 5 minutes
  TRIAL_CONVERSION: 300,        // 5 minutes
  MEMBER_INVITE_SEND: 55,       // just under the 1-minute cadence
  AI_COACH_RETENTION: 300,      // 5 minutes
  // Push jobs keep the lock for the whole TTL (holdUntilExpiry), so an instance whose timer
  // fires a moment after another finished can't send the same pushes again.
  ATTENDANCE_REMINDER: 1800,       // 30 minutes
  MEMBERSHIP_EXPIRY_WARNING: 1800, // 30 minutes
} as const;

export const BATCH_SIZE = 100;
