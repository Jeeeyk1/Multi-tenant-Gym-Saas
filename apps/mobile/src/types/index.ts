import type { AiCoachRole, BadgeCategory, BadgeRarity, BadgeTier, JoinRequestStatus, NutritionDayStatus, OverloadKind, OverloadResult, ResolvedCodeType } from '../constants/enums';
// Auth
export interface ResolveCodeResponse {
  type: ResolvedCodeType;
  name: string;
  /** Gym codes only. */
  code?: string;
  logoUrl?: string | null;
  primaryColor?: string | null;
  secondaryColor?: string | null;
}

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    email: string;
    fullName: string;
  };
}

export interface JwtPayload {
  sub: string;
  email: string;
  gymId: string;
  gymCode: string;
  roles: string[];
  permissions: string[];
  type: 'gym' | 'org';
  exp: number;
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  gymId: string;
  gymCode: string;
  roles: string[];
  permissions: string[];
}

// Membership
export interface MembershipPlan {
  id: string;
  name: string;
  type: string;
  price: number;
  durationDays: number;
  description?: string | null;
  isActive?: boolean;
}

export interface GymMember {
  id: string;
  membershipNumber: string;
  status: 'ACTIVE' | 'EXPIRED' | 'SUSPENDED';
  expiryDate: string;
  qrCodeToken: string;
  user: {
    id: string;
    email: string;
    fullName: string;
  };
  /** Null for a member registered with an expiry date and no plan (manual registration). */
  plan: MembershipPlan | null;
  renewals?: MembershipRenewal[];
  privacy?: MemberPrivacy | null;
}

export interface MemberPrivacy {
  hideCheckinVisibility: boolean;
  hideFromMemberList: boolean;
}

export interface PublicActiveCheckin {
  memberId: string;
  userId: string;
  fullName: string;
  checkedInAt: string;
}

export interface PublicActiveCheckinsResult {
  totalCount: number;
  visible: PublicActiveCheckin[];
}

export interface MembershipRenewal {
  id: string;
  previousExpiry: string;
  newExpiry: string;
  amountPaid: number;
  paymentMethod: string | null;
  notes: string | null;
  renewedAt: string;
  renewedByUser: {
    id: string;
    fullName: string;
  };
}

// Check-in
export interface CheckIn {
  id: string;
  checkedInAt: string;
  checkedOutAt: string | null;
  method: 'APP_SELF_CHECKIN' | 'MANUAL_STAFF' | 'QR_STAFF_SCAN' | 'QR_SELF_SCAN';
  /** True when the gym's auto check-out closed the visit; its length is then the cut-off, not time trained. */
  isAutoCheckout?: boolean;
  member?: {
    id: string;
    membershipNumber: string;
    user: { fullName: string };
  };
}

// Announcements
export interface Announcement {
  id: string;
  title: string;
  content: string;
  isPinned: boolean;
  /** Null only on announcements published before the API stored the publish time. */
  publishAt: string | null;
  createdAt: string;
  expiresAt: string | null;
  status: 'PUBLISHED' | 'SCHEDULED' | 'EXPIRED' | 'ARCHIVED';
  createdByUser: {
    id: string;
    fullName: string;
  };
  readAt?: string | null;
}

// Chat
export interface ChatReaction {
  emoji: string;
  userId: string;
}

export interface ChatMessage {
  id: string;
  content: string | null;
  isDeleted: boolean;
  sentAt: string;
  sender: {
    id: string;
    fullName: string;
  };
  reactions: ChatReaction[];
  replyTo: ChatMessage | null;
}

/** GET /gyms/:gymId/chat/rules */
export interface CommunityRules {
  version: number;
  rules: string[];
  accepted: boolean;
  /** Whether the API refuses posts until accepted. The app asks either way. */
  required: boolean;
}

/** GET /gyms/:gymId/chat/blocks */
export interface BlockedUser {
  userId: string;
  fullName: string;
  blockedAt: string;
}

/** A member's request to join a channel that needs approval. */
export interface JoinRequestView {
  id: string;
  status: JoinRequestStatus;
  createdAt: string;
  decidedAt: string | null;
}

/** A community channel as staff manage it. General is the default one (isDefault). */
export interface ChannelSummary {
  id: string;
  name: string;
  description: string | null;
  isDefault: boolean;
  requiresApproval: boolean;
  archived: boolean;
  createdAt: string;
}

/** GET /gyms/:gymId/channels — a channel and where the caller stands in it. */
export interface ChannelView extends ChannelSummary {
  memberCount: number;
  /** Always true for General, and for moderators in every channel. */
  joined: boolean;
  /** The caller's latest pending or declined request while not joined; null otherwise. */
  joinRequest: JoinRequestView | null;
  /** Messages by others since lastReadAt; 0 when not joined. */
  unreadCount: number;
  lastReadAt: string | null;
}

/** POST /gyms/:gymId/channels/:channelId/join */
export interface JoinChannelResult {
  joined: boolean;
  joinRequest: JoinRequestView | null;
}

// Member profile (onboarding data)
export interface MemberProfile {
  id?: string;
  memberId: string;
  age?: number | null;
  weightKg?: number | null;
  targetWeightKg?: number | null;
  heightCm?: number | null;
  fitnessGoal?: string | null;
  activityLevel?: string | null;
  daysPerWeek?: number | null;
  experienceLevel?: string | null;
  preferredStyle?: string | null;
  dietType?: string | null;
  injuries?: string | null;
  /** Allergen values (constants/enums Allergen). Members only; staff don't see them. */
  allergies?: string[];
  allergyNote?: string | null;
  /** Calorie formula only. MALE | FEMALE | UNSPECIFIED */
  sex?: string | null;
  /** Display preference; values are always stored in kg / cm. METRIC | IMPERIAL */
  unitSystem?: string;
  healthCaution?: boolean;
  healthDataConsentAt?: string | null;
  onboardingDone: boolean;
}

/** Body for PATCH me/profile. `healthDataConsent` is write-only. */
export type MemberProfileUpdate = Partial<
  Omit<MemberProfile, 'id' | 'memberId' | 'healthDataConsentAt'>
> & { healthDataConsent?: boolean };

// Fitness plan — GET/POST /gyms/:gymId/members/:memberId/fitness-plan…

export interface DailyTargets {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  waterMl: number;
}

export interface PaceOption {
  pace: string;
  available: boolean;
  unavailableReason: string | null;
  /** Negative while losing, positive while gaining. */
  weeklyRateKg: number;
  targets: DailyTargets;
  weeksToGoal: number | null;
  /** YYYY-MM-DD */
  targetDate: string | null;
}

export interface FitnessPlanOptions {
  calculatorVersion: number;
  direction: string;
  bmrKcal: number;
  tdeeKcal: number;
  maintenance: DailyTargets;
  /** STEADY, BALANCED, FAST — empty when direction is MAINTAIN. */
  options: PaceOption[];
  recommendedPace: string | null;
  adviseProfessional: boolean;
}

export interface FitnessPlan {
  id: string;
  calculatorVersion: number;
  direction: string;
  goalPace: string | null;
  fitnessGoal: string;
  weightKg: number;
  targetWeightKg: number | null;
  bmrKcal: number;
  tdeeKcal: number;
  targetKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  waterMl: number;
  weeklyRateKg: number;
  targetDate: string | null;
  createdAt: string;
}

export interface Macros {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export interface DailyNutrition {
  date: string;
  entries: number;
  eaten: Macros;
  targets: (Macros & { waterMl: number }) | null;
  remaining: Macros | null;
}

// Staff — active check-in (member is always present for staff views)
export interface StaffCheckIn {
  id: string;
  checkedInAt: string;
  isOutOfHours: boolean;
  method: 'APP_SELF_CHECKIN' | 'MANUAL_STAFF' | 'QR_STAFF_SCAN' | 'QR_SELF_SCAN';
  member: {
    id: string;
    membershipNumber: string;
    privacy: { hideCheckinVisibility: boolean };
    user: { id: string; fullName: string };
  };
}

// Staff — member list item (shape returned by GET /gyms/:gymId/members)
export interface MemberListItem {
  id: string;
  membershipNumber: string;
  status: 'ACTIVE' | 'EXPIRED' | 'SUSPENDED';
  expiryDate: string;
  joinedAt: string;
  user: { id: string; email: string; fullName: string; phone: string | null };
  membershipPlan: { id: string; name: string; type: string } | null;
}

export interface MembersPage {
  data: MemberListItem[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

// Staff — announcement (returned by GET /gyms/:gymId/announcements)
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

// Staff — full member detail (returned by GET /gyms/:gymId/members/:memberId)
export interface MemberDetail {
  id: string;
  gymId: string;
  membershipNumber: string;
  status: 'ACTIVE' | 'EXPIRED' | 'SUSPENDED';
  qrCodeToken: string;
  expiryDate: string;
  joinedAt: string;
  updatedAt: string;
  user: { id: string; email: string; fullName: string; phone: string | null };
  membershipPlan: {
    id: string;
    name: string;
    type: string;
    price: number;
    durationDays: number;
  } | null;
}

// Staff — renewal audit record (from GET /gyms/:gymId/members/:memberId/renewals)
export interface RenewalRecord {
  id: string;
  previousExpiry: string;
  newExpiry: string;
  amountPaid: number;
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

// AI features
export interface WorkoutExercise {
  name: string;
  sets: number | null;
  reps: string | null;
  restSec: number | null;
  tip: string | null;
}

export interface WorkoutSection {
  title: string;
  exercises: WorkoutExercise[];
}

export interface WorkoutDay {
  day: string;
  focus: string;
  totalDurationMin: number;
  sections: WorkoutSection[];
}

export interface WorkoutWeekPlan {
  weekPlan: WorkoutDay[];
}

/** GET …/ai/exercise-media. The clip URL is null and the photo list empty when the exercise has none. */
export interface ExerciseMedia {
  /** Muscle-map clip key, e.g. "side_delts". */
  muscleGroup: string | null;
  muscleClipUrl: string | null;
  /** Start and finish position photos. */
  imageUrls: string[];
}

export interface ExerciseInstructions {
  targetMuscles: string[];
  steps: string[];
  commonMistakes: string[];
  easier: string;
  harder: string;
}

export interface WorkoutSuggestion {
  suggestion: string;
  /** False when health data consent is off: the plan was built without age, body stats or injuries. */
  healthDataUsed: boolean;
}

export type WorkoutFocus = 'AUTO' | 'FULL_BODY' | 'UPPER_BODY' | 'LOWER_BODY' | 'CORE';
export type WorkoutEmphasis = 'BALANCED' | 'BUILD_MUSCLE' | 'BURN_FAT' | 'STRENGTH' | 'ENDURANCE';

export interface WorkoutPlanRequest {
  focus?: WorkoutFocus;
  emphasis?: WorkoutEmphasis;
  daysPerWeek?: number;
  sessionMinutes?: number;
}

export interface MealSuggestion {
  suggestion: string;
  /** False when health data consent is off: the plan was built without age or body stats. */
  healthDataUsed: boolean;
}

export type MealPlanMode = 'FULL_DAY' | 'SINGLE_MEAL';

/** Optional steer for a meal suggestion (apps/api MealStyle). */
export type MealStyle = 'QUICK' | 'BUDGET' | 'HIGH_PROTEIN' | 'LIGHT';

export interface MealPlanRequest {
  mode: MealPlanMode;
  targetCalories?: number;
  mealCount?: number;
  targetProteinG?: number;
  style?: MealStyle;
}

export interface PlannedMeal {
  name: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  items: string[];
}

export interface MealPlan {
  mode: MealPlanMode;
  title: string;
  targetCalories: number;
  totalCalories: number;
  totalProteinG: number;
  meals: PlannedMeal[];
  tips: string[];
}

export interface MealAnalysis {
  description: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  notes: string;
}

export interface FoodLog {
  id: string;
  description: string;
  calories: number | null;
  proteinG: string | null;
  carbsG: string | null;
  fatG: string | null;
  /** The uploaded photo of a photo-logged meal. */
  photoUrl: string | null;
  loggedAt: string;
}

// Leaderboard
export interface Exercise {
  id: string;
  name: string;
  category: string;
  gymId: string | null;
}

export interface CheckinsTrendPoint {
  date: string;
  count: number;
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

// Workout sessions
export type WorkoutType = 'Strength' | 'Cardio' | 'HIIT' | 'CrossFit' | 'Yoga' | 'Other';

export interface WorkoutSession {
  id: string;
  workoutType: WorkoutType | string;
  startedAt: string;
  endedAt: string;
  durationMinutes: number;
  caloriesBurned: number | null;
  avgHeartRate: number | null;
  source: 'manual' | 'healthkit';
  createdAt: string;
}

/** How an exercise compared with the member's previous session of it, as the API stored it. */
export interface ExerciseProgress {
  exerciseId: string;
  /** First position of the exercise in the session; an exercise done twice is compared as one. */
  exercisePosition: number;
  result: OverloadResult;
  /** Null for BASELINE. */
  kind: OverloadKind | null;
  /** In the kind's unit: kg, reps or seconds. */
  previousValue: number | null;
  currentValue: number | null;
}

/** POST /gyms/:gymId/workout-sessions response: the session plus one progress entry per exercise. */
export interface LoggedWorkoutSession extends WorkoutSession {
  progress: ExerciseProgress[];
}

/** GET /gyms/:gymId/workout-sessions/:sessionId — one session with its exercises in the order they were done. */
export interface WorkoutSessionDetail extends WorkoutSession {
  routineId: string | null;
  /** The saved workout it was started from; null when there wasn't one or it has been deleted. */
  routineName: string | null;
  exercises: {
    /** Null when the exercise has since left the library. */
    exercise: LibraryExercise | null;
    sets: LoggedSet[];
    /** Null for sessions saved before progress tracking. */
    progress: ExerciseProgress | null;
  }[];
}

/** GET /workout-sessions/summary — totals across all of the member's sessions. */
export interface WorkoutSummary {
  totalSessions: number;
  totalMinutes: number;
  mostTrainedType: string | null;
}

export interface WorkoutSessionsPage {
  data: WorkoutSession[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

/** GET /exercise-library. Photos are [start, finish]; the clip and photos are empty when the exercise has none. */
export interface LibraryExercise {
  id: string;
  /** Title Case from the dataset, e.g. "Barbell Bench Press - Medium Grip". Shown as-is. */
  name: string;
  category: string;
  level: string;
  /** Lowercase from the dataset, e.g. "barbell", "body only". */
  equipment: string | null;
  /** Lowercase LibraryMuscle values. */
  primaryMuscles: string[];
  isCommon: boolean;
  muscleGroup: string | null;
  muscleClipUrl: string | null;
  imageUrls: string[];
}

export interface LibraryExercisePage {
  data: LibraryExercise[];
  meta: { total: number; page: number; limit: number };
}

export interface WorkoutRoutineExercise {
  /** Null when the exercise has since been removed from the library. */
  exercise: LibraryExercise | null;
  restSeconds: number;
  targetSets: number | null;
}

/** GET /gyms/:gymId/workout-routines. Members see these as "My workouts". */
export interface WorkoutRoutine {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  exercises: WorkoutRoutineExercise[];
}

/** Body of POST and PUT /gyms/:gymId/workout-routines. PUT replaces the whole routine. */
export interface SaveWorkoutRoutineInput {
  name: string;
  exercises: { exerciseId: string; restSeconds?: number; targetSets?: number }[];
}

/** One logged set. Exactly one of reps and durationSeconds is set; weight is optional. */
export interface LoggedSet {
  setNumber: number;
  reps: number | null;
  durationSeconds: number | null;
  weightKg: number | null;
}

/** GET /gyms/:gymId/workout-sessions/last-sets — the member's sets the last time they did each exercise. */
export interface LastSets {
  exerciseId: string;
  performedAt: string;
  sets: LoggedSet[];
}

/** POST /exercise-library/resolve — the library exercise for each name, or null when none matches. */
export interface ResolvedExerciseName {
  name: string;
  exercise: LibraryExercise | null;
}

/** POST /gyms/:gymId/workout-sessions body. */
export interface LogWorkoutSessionInput {
  workoutType: string;
  startedAt: string;
  endedAt: string;
  durationMinutes: number;
  caloriesBurned?: number;
  avgHeartRate?: number;
  notes?: string;
  routineId?: string;
  /** Picked when the workout starts; a retry with the same id returns the session already saved. */
  clientSessionId?: string;
  exercises?: {
    exerciseId: string;
    sets: { reps?: number; durationSeconds?: number; weightKg?: number }[];
  }[];
}

// Badges
export interface CustomBadge {
  id: string;
  category: BadgeCategory;
  name: string;
  description: string | null;
  icon: string;
  color: string;
  isActive: boolean;
}

// A member equips one badge per category.
export type { BadgeCategory, BadgeRarity, BadgeTier } from '../constants/enums';

export interface MemberBadge {
  id: string;
  /** EPIC or LEGENDARY when few members of the gym hold it. */
  rarity: BadgeRarity | null;
  category: BadgeCategory;
  source: 'AUTO_SYSTEM' | 'AUTO_CYCLE' | 'AUTO_MILESTONE' | 'STAFF_AWARD';
  badgeRank: BadgeTier | null;
  proofNotes: string | null;
  awardedAt: string;
  expiresAt: string | null;
  seenAt: string | null;
  cycleId: string | null;
  isEquipped: boolean;
  /** `tier` is set for tiered catalog badges (e.g. the nutrition and overload ones). */
  badgeCatalog: {
    id: string;
    key: string;
    name: string;
    description: string | null;
    icon: string;
    color: string;
    tier: BadgeTier | null;
  } | null;
  customBadge: { id: string; name: string; icon: string; color: string; description: string | null } | null;
  milestoneBadge: {
    id: string;
    badgeName: string;
    description: string | null;
    icon: string;
    color: string;
    tier: BadgeTier | null;
    weightKg: number;
    exercise: { name: string };
  } | null;
}

/** A badge as shown next to a member's name (chat, leaderboard, Who's Here). */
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
  /** Up to three, in category order. */
  badges: EquippedBadge[];
}

export interface CollectionBadge {
  key: string;
  /** The catalog badge's rule (a BadgeCriteriaType, possibly one the app doesn't list); null for milestone and custom badges. */
  criteriaType: string | null;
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

// API errors
export interface ApiError {
  statusCode: number;
  error: string;
  code: string;
  message: string;
}

export interface InsightsStep {
  tool: string;
  label: string;
  data: unknown;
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

export interface InsightsHistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface WeightLog {
  id: string;
  /** Decimal from the API — normalise with toNumber(). */
  weightKg: string | number;
  notes: string | null;
  loggedAt: string;
}

export interface WeighInResult {
  weightKg: number;
  loggedAt: string;
  /** At (or within 0.5 kg of) the active plan's goal weight. */
  goalReached: boolean;
  /** The plan was recalculated because weight moved 2 kg or more. */
  planUpdated: boolean;
  plan: FitnessPlan | null;
}

export interface AiFeatureUsage {
  feature: string;
  used: number;
  limit: number;
  remaining: number;
}

export interface AiUsage {
  resetsAt: string;
  features: AiFeatureUsage[];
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

// Progress calendar. Dates are YYYY-MM-DD and months YYYY-MM, in the gym's timezone; days with nothing are absent.
export interface NutritionCalendarDay {
  date: string;
  entries: number;
  /** Meals with a calorie estimate; `kcal` only counts these. */
  estimatedEntries: number;
  kcal: number;
  /** Can carry one decimal (135.8). */
  proteinG: number;
  /** The plan's targets that day; null when there was no plan. */
  targetKcal: number | null;
  targetProteinG: number | null;
  calorieHit: boolean;
  proteinHit: boolean;
  status: NutritionDayStatus;
}

export interface NutritionCalendar {
  month: string;
  /** Today in the gym's timezone. */
  today: string;
  days: NutritionCalendarDay[];
}

export interface WorkoutCalendarDay {
  date: string;
  sessions: number;
  minutes: number;
  /** Exercises that beat last time that day. */
  improvedExercises: number;
  /** The day's sessions, oldest first. `localTime` is HH:MM in the gym's timezone, for display. */
  sessionList: { id: string; workoutType: string; startedAt: string; localTime: string; durationMinutes: number }[];
}

export interface WorkoutCalendar {
  month: string;
  /** Today in the gym's timezone. */
  today: string;
  days: WorkoutCalendarDay[];
  /** Mondays (YYYY-MM-DD) of deload weeks that overlap the month. */
  deloadWeeks: string[];
  /** The member's current progressive-overload streak in weeks, as of `today` whatever the month (badge rule). */
  overloadWeekStreak: number;
}

/** GET /gyms/:gymId/deload-weeks (also what marking and unmarking return). Weeks are Mondays, gym timezone. */
export interface DeloadWeeks {
  currentWeek: string;
  previousWeek: string;
  /** The member's deload weeks around now (recent ones and any ahead). */
  weeks: string[];
  canMarkCurrent: boolean;
  canMarkPrevious: boolean;
  /** When the window blocks this week: the first Monday that can be marked. Null otherwise. */
  nextAvailableWeek: string | null;
  /** One deload week in any this many weeks. */
  windowWeeks: number;
}

// AI coach chat (GET/POST /gyms/:gymId/members/:memberId/ai/coach/…)
export interface CoachConversation {
  id: string;
  title: string;
  createdAt: string;
  lastMessageAt: string;
}

export interface CoachMessage {
  id: string;
  role: AiCoachRole;
  content: string;
  createdAt: string;
}

export interface CoachPage<T> {
  items: T[];
  /** Pass as `before` for the next (older) page; null when there is none. */
  nextCursor: string | null;
}

/** GET …/ai/coach/conversations/:id — items are oldest first. */
export interface CoachConversationPage extends CoachPage<CoachMessage> {
  conversation: CoachConversation;
}

/** POST …/ai/coach/messages */
export interface SendCoachMessageResult {
  conversation: CoachConversation;
  /** The member's message and the coach's reply. */
  messages: CoachMessage[];
}
