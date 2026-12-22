// Shapes returned by the API — kept in sync with the backend response selects

import type { BadgeCategory, BadgeRarity, BadgeTier, JoinRequestStatus, RenewalDueRange } from '@gym-saas/contracts';

export interface MembershipPlan {
  id: string;
  name: string;
  type: string;
  description: string | null;
  /** Decimal, sent as a string. Display with formatPeso. */
  price: string;
  durationDays: number;
  isActive: boolean;
}

export interface StaffCheckIn {
  id: string;
  checkedInAt: string;
  checkedOutAt?: string | null;
  isOutOfHours: boolean;
  isAutoCheckout?: boolean;
  method: 'APP_SELF_CHECKIN' | 'MANUAL_STAFF' | 'QR_STAFF_SCAN' | 'QR_SELF_SCAN';
  member: {
    id: string;
    membershipNumber: string;
    privacy?: { hideCheckinVisibility: boolean };
    user: { id: string; fullName: string };
  };
}

export interface CheckInsPage {
  data: StaffCheckIn[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export interface CheckinsTrendPoint {
  date: string;
  count: number;
}

export interface MemberListItem {
  id: string;
  membershipNumber: string;
  status: 'ACTIVE' | 'EXPIRED' | 'SUSPENDED' | 'DELETED';
  expiryDate: string;
  joinedAt: string;
  user: { id: string; email: string; fullName: string; phone: string | null };
  membershipPlan: { id: string; name: string; type: string } | null;
}

export interface MembersPage {
  data: MemberListItem[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export interface MemberDetail {
  id: string;
  gymId: string;
  membershipNumber: string;
  status: 'ACTIVE' | 'EXPIRED' | 'SUSPENDED' | 'DELETED';
  qrCodeToken: string;
  expiryDate: string;
  joinedAt: string;
  updatedAt: string;
  user: { id: string; email: string; fullName: string; phone: string | null };
  membershipPlan: {
    id: string;
    name: string;
    type: string;
    /** Decimal, sent as a string. */
    price: string;
    durationDays: number;
  } | null;
}

export interface RenewalRecord {
  id: string;
  previousExpiry: string;
  newExpiry: string;
  /** Decimal, sent as a string. */
  amountPaid: string;
  paymentMethod: string | null;
  notes: string | null;
  renewedAt: string;
  renewedByUser: { id: string; fullName: string };
}

export interface GymRenewal extends RenewalRecord {
  member: {
    id: string;
    membershipNumber: string;
    user: { id: string; fullName: string };
    membershipPlan: { id: string; name: string; type: string } | null;
  };
}

/** A row of GET members/renewals-due: a membership expiring soon or recently expired. */
export interface RenewalDueMember {
  id: string;
  membershipNumber: string;
  status: MemberListItem['status'];
  /** Calendar date, YYYY-MM-DD. */
  expiryDate: string;
  user: { id: string; fullName: string };
  membershipPlan: MemberDetail['membershipPlan'];
  lastCheckInAt: string | null;
}

export interface RenewalsDuePage {
  range: RenewalDueRange;
  /** The gym's local date the windows were counted from, YYYY-MM-DD. */
  today: string;
  data: RenewalDueMember[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  replyToId: string | null;
  type: string;
  content: string;
  isDeleted: boolean;
  isPinned: boolean;
  sentAt: string;
  editedAt: string | null;
  sender: { id: string; fullName: string };
  reactions: { userId: string; emoji: string; reactedAt: string }[];
  replyTo: {
    id: string;
    senderId: string;
    content: string;
    isDeleted: boolean;
    sender: { id: string; fullName: string };
  } | null;
}

/** One message in the moderation queue (GET /gyms/:gymId/chat/reports). */
export interface ReportedMessage {
  messageId: string;
  conversation: { id: string; name: string | null; type: string };
  /** null when the message was already deleted. */
  content: string | null;
  sender: { id: string; fullName: string };
  sentAt: string;
  reportCount: number;
  latestReportAt: string;
  reports: { reason: string; note: string | null; reporter: { id: string; fullName: string }; createdAt: string }[];
}

export interface ReportQueuePage {
  data: ReportedMessage[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export interface Conversation {
  id: string;
  gymId: string;
  type: string;
  name: string | null;
}

/** A community channel as staff see it after creating, editing, archiving or restoring it. */
export interface ChannelSummary {
  id: string;
  name: string;
  description: string | null;
  /** General: everyone is in it, it is always open and can't be archived. */
  isDefault: boolean;
  requiresApproval: boolean;
  archived: boolean;
  createdAt: string;
}

export interface JoinRequestView {
  id: string;
  status: JoinRequestStatus;
  createdAt: string;
  decidedAt: string | null;
}

/** A channel in the caller's list (GET /gyms/:gymId/channels). Moderators are always `joined`. */
export interface ChannelView extends ChannelSummary {
  memberCount: number;
  joined: boolean;
  joinRequest: JoinRequestView | null;
  unreadCount: number;
  lastReadAt: string | null;
}

/** A pending request in the staff queue (GET /gyms/:gymId/channels/join-requests). */
export interface PendingJoinRequest {
  id: string;
  createdAt: string;
  user: { id: string; fullName: string };
  channel: { id: string; name: string };
}

export interface JoinRequestPage {
  data: PendingJoinRequest[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export interface StaffMember {
  kind: 'STAFF';
  id: string;
  isActive: boolean;
  joinedAt: string;
  user: { id: string; email: string; fullName: string; phone: string | null };
  roles: { id: string; assignedAt: string; role: { id: string; name: string } }[];
  /** True until the person sets a password from their invite email (staff added before invitations needed accepting). */
  activationPending: boolean;
}

/** Someone invited to the team who hasn't accepted yet. Only what the inviter typed. */
export interface StaffInvitation {
  kind: 'INVITATION';
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: string | null;
  expiresAt: string;
  createdAt: string;
  /** The link has run out; resending sends a new one. */
  expired: boolean;
}

/** GET /gyms/:gymId/staff: staff records, then open invitations. */
export type StaffListEntry = StaffMember | StaffInvitation;

export interface GymRole {
  id: string;
  name: string;
  description: string | null;
}

export interface GymProfile {
  description: string | null;
  logoUrl: string | null;
  coverPhotoUrl: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  facebookUrl: string | null;
  instagramUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
}

export interface GymSchedule {
  dayOfWeek: number;
  openTime: string | null;
  closeTime: string | null;
  isClosed: boolean;
}

export interface GymDetail {
  id: string;
  name: string;
  code: string;
  status: string;
  timezone: string;
  address: string | null;
  city: string | null;
  country: string;
  profile: GymProfile | null;
  schedules: GymSchedule[];
}

// ── Leaderboard ────────────────────────────────────────────────────────────

export interface Exercise {
  id: string;
  name: string;
  category: string;
  gymId: string | null;
}

export interface LeaderboardConfigItem {
  id: string;
  displayOrder: number;
  isActive: boolean;
  exercise: { id: string; name: string; category: string };
}

export interface PrSubmission {
  id: string;
  gymId: string;
  weightKg: number;
  reps: number;
  estimated1rm: number;
  photoUrl: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  submissionType: 'SELF' | 'STAFF';
  notes: string | null;
  rejectionReason: string | null;
  submittedAt: string;
  reviewedAt: string | null;
  exercise: { id: string; name: string; category: string };
  member: {
    id: string;
    membershipNumber: string;
    user: { id: string; fullName: string };
  };
  submittedByUser: { id: string; fullName: string };
  reviewedByUser: { id: string; fullName: string } | null;
}

export interface LeaderboardEntry {
  rank: number;
  id: string;
  weightKg: number;
  reps: number;
  estimated1rm: number;
  photoUrl: string;
  submittedAt: string;
  member: { user: { id: string; fullName: string } };
}

export interface LeaderboardExerciseResult {
  exercise: { id: string; name: string; category: string };
  displayOrder: number;
  entries: LeaderboardEntry[];
}

// ── Badges ─────────────────────────────────────────────────────────────────

export interface BadgeCatalogEntry {
  id: string;
  key: string;
  name: string;
  description: string | null;
  icon: string;
  color: string;
  criteriaType: string;
  criteriaValue: number | null;
  isAutoAwarded: boolean;
}

export interface GymCustomBadge {
  id: string;
  gymId: string;
  category: BadgeCategory;
  name: string;
  description: string | null;
  icon: string;
  color: string;
  isActive: boolean;
  createdAt: string;
}

export interface ExerciseMilestoneBadge {
  id: string;
  gymId: string;
  exerciseId: string;
  badgeName: string;
  description: string | null;
  weightKg: number;
  /** Set for lift-ladder rungs; null for older single-weight milestones. */
  tier: BadgeTier | null;
  icon: string;
  color: string;
  isActive: boolean;
  createdAt: string;
  exercise: { id: string; name: string };
}

export interface MemberBadge {
  id: string;
  memberId: string;
  gymId: string;
  category: BadgeCategory;
  rarity: BadgeRarity | null;
  source: 'AUTO_SYSTEM' | 'AUTO_CYCLE' | 'AUTO_MILESTONE' | 'STAFF_AWARD';
  badgeRank: BadgeTier | null;
  proofNotes: string | null;
  expiresAt: string | null;
  isEquipped: boolean;
  awardedAt: string;
  badgeCatalog: BadgeCatalogEntry | null;
  customBadge: GymCustomBadge | null;
  milestoneBadge: (ExerciseMilestoneBadge & { exercise: { id: string; name: string } }) | null;
  cycle: { id: string; startedAt: string; endedAt: string | null } | null;
}

/** A badge as shown next to a member's name. */
export interface EquippedBadge {
  memberBadgeId: string;
  /** The badge definition, same as `CollectionBadge.key`. */
  key: string;
  rarity: BadgeRarity | null;
  category: BadgeCategory;
  name: string;
  description: string | null;
  icon: string;
  color: string;
  tier: BadgeTier | null;
  awardedAt: string;
}

export interface EquippedBadgeRow {
  userId: string;
  /** Up to three, one per category. */
  badges: EquippedBadge[];
}

export interface LadderWeights {
  BRONZE: number;
  SILVER: number;
  GOLD: number;
}

export interface BadgeLadder {
  exercise: { id: string; name: string };
  enabled: boolean;
  weights: LadderWeights | null;
  suggested: LadderWeights;
}

export interface CollectionBadge {
  key: string;
  category: BadgeCategory;
  name: string;
  description: string | null;
  icon: string;
  color: string;
  tier: BadgeTier | null;
  exercise: { id: string; name: string } | null;
  earned: {
    memberBadgeId: string;
    awardedAt: string;
    expiresAt: string | null;
    expired: boolean;
    isEquipped: boolean;
    seenAt: string | null;
  } | null;
  timesEarned: number;
  progress: { current: number; target: number; unit: string } | null;
  rarityPct: number | null;
  rarity: BadgeRarity | null;
}

export interface BadgeCollection {
  earnedCount: number;
  totalCount: number;
  categories: { category: BadgeCategory; equipped: CollectionBadge | null; badges: CollectionBadge[] }[];
}

export interface StaffAnnouncement {
  id: string;
  gymId: string;
  title: string;
  content: string;
  status: 'PUBLISHED' | 'SCHEDULED' | 'EXPIRED' | 'ARCHIVED' | 'DRAFT';
  targetAudience: string | null;
  isPinned: boolean;
  publishAt: string | null;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
  createdByUser: { id: string; fullName: string };
}

export interface InsightsStep {
  tool: string;
  label: string;
  data: unknown;
}

export interface AiPoolStatus {
  usedUsdMicros: number;
  capUsdMicros: number;
  usedPct: number;
  resetsAt: string;
  /** The reset day (YYYY-MM-DD) in the gym's timezone. Use this for display. */
  resetsOn: string;
}

/** GET /gyms/:gymId/insights/usage */
export interface AiUsageView {
  assistant: { pool: AiPoolStatus; today: { used: number; limit: number } } | null;
  members: AiPoolStatus | null;
  canAskRevenue: boolean;
}

/** An action the assistant proposed. Nothing happens until the user confirms it. */
export interface InsightsPendingAction {
  id: string;
  action: 'register_member' | 'renew_membership' | 'suspend_member' | 'reactivate_member';
  summary: string;
  confirmLabel: string;
  expiresAt: string;
}

export interface InsightsResult {
  answer: string;
  toolsUsed: string[];
  steps: InsightsStep[];
  pendingAction: InsightsPendingAction | null;
}

export interface GymSubscription {
  id: string;
  status: 'PENDING_PAYMENT' | 'ACTIVE' | 'PAST_DUE' | 'SUSPENDED' | 'CANCELLED';
  billingCycle: 'MONTHLY' | 'YEARLY';
  currentPeriodStart: string;
  currentPeriodEnd: string;
  plan: { id: string; name: string; tier: string; priceMonthly: number; priceYearly: number | null };
}

export interface GymInvoice {
  id: string;
  invoiceNumber: string;
  status: 'OPEN' | 'AWAITING_VERIFICATION' | 'PAID' | 'REJECTED' | 'VOID';
  amount: number;
  currency: string;
  dueAt: string | null;
  paymentReference: string | null;
  rejectionReason: string | null;
  createdAt: string;
}

export interface MySubscriptionResponse {
  subscription: GymSubscription;
  invoice: GymInvoice | null;
  paymentInstructions: { gcash: string | null; bank: string | null; note: string };
}

/** GET /gyms/:gymId/members/expiring — active memberships ending soon (gym's local dates). */
export interface ExpiringMemberships {
  days: number;
  from: string;
  to: string;
  expiringSoon: number;
  expired: number;
  soonest: { id: string; fullName: string; membershipNumber: string; expiryDate: string }[];
}
