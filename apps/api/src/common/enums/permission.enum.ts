/**
 * Permission keys. Staff keys match the `permissions` table (db/seeds/002_permissions.sql). The member keys
 * (`checkins.self`, `announcements.view`, `leaderboard.submit.self`) are granted to every member in the token
 * (`MEMBER_PERMISSIONS` in modules/identity/domain/gym-claims.ts) and aren't stored.
 */
export enum Permission {
  /** The member list and badges: name and status. */
  MEMBERS_VIEW = 'members.view',
  /** Contact details, plan, prices, renewals and payments. Trainers don't have it. */
  MEMBERS_DETAILS = 'members.details',
  MEMBERS_CREATE = 'members.create',
  MEMBERS_EDIT = 'members.edit',
  MEMBERS_RENEW = 'members.renew',
  MEMBERS_SUSPEND = 'members.suspend',
  MEMBERS_MANAGE = 'members.manage',
  MEMBERS_DELETE = 'members.delete',
  CHECKINS_VIEW = 'checkins.view',
  CHECKINS_MANAGE = 'checkins.manage',
  CHECKINS_SELF = 'checkins.self',
  REPORTS_VIEW = 'reports.view',
  STAFF_VIEW = 'staff.view',
  STAFF_MANAGE = 'staff.manage',
  ANNOUNCEMENTS_VIEW = 'announcements.view',
  ANNOUNCEMENTS_MANAGE = 'announcements.manage',
  /** Moderate community chat: delete messages, the reports queue, read every channel. */
  CHAT_MANAGE = 'chat.manage',
  /** Create, edit and archive community channels; approve or decline join requests. Owner and Staff. */
  CHAT_CHANNELS_MANAGE = 'chat.channels.manage',
  PLANS_VIEW = 'plans.view',
  GYM_SETTINGS = 'gym.settings',
  LEADERBOARD_VIEW = 'leaderboard.view',
  LEADERBOARD_SUBMIT = 'leaderboard.submit',
  /** Members: submit their own PR. It always waits for staff review. */
  LEADERBOARD_SUBMIT_SELF = 'leaderboard.submit.self',
  LEADERBOARD_REVIEW = 'leaderboard.review',
  LEADERBOARD_MANAGE = 'leaderboard.manage',
  BADGES_MANAGE = 'badges.manage',
  BADGES_AWARD = 'badges.award',
  INSIGHTS_QUERY = 'insights.query',
  BILLING_MANAGE = 'billing.manage',
}
