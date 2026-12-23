// Mirror of apps/api/src/common/enums — keep values in sync with backend

export enum FitnessGoal {
  LOSE_WEIGHT  = 'LOSE_WEIGHT',
  BUILD_MUSCLE = 'BUILD_MUSCLE',
  GET_FIT      = 'GET_FIT',
  STAY_HEALTHY = 'STAY_HEALTHY',
  OTHER        = 'OTHER',
}

export enum ActivityLevel {
  SEDENTARY   = 'SEDENTARY',
  LIGHT       = 'LIGHT',
  MODERATE    = 'MODERATE',
  VERY_ACTIVE = 'VERY_ACTIVE',
  ATHLETE     = 'ATHLETE',
}

export enum ExperienceLevel {
  BEGINNER     = 'BEGINNER',
  INTERMEDIATE = 'INTERMEDIATE',
  ADVANCED     = 'ADVANCED',
}

export enum PreferredStyle {
  WEIGHTS = 'WEIGHTS',
  CARDIO  = 'CARDIO',
  MIXED   = 'MIXED',
  HIIT    = 'HIIT',
}

export enum DietType {
  NONE         = 'NONE',
  VEGETARIAN   = 'VEGETARIAN',
  VEGAN        = 'VEGAN',
  HALAL        = 'HALAL',
  GLUTEN_FREE  = 'GLUTEN_FREE',
}

/** Food allergens on the profile; meal plans and the coach leave them out. Mirrors the API's Allergen enum. */
export enum Allergen {
  PEANUTS   = 'PEANUTS',
  TREE_NUTS = 'TREE_NUTS',
  DAIRY     = 'DAIRY',
  EGGS      = 'EGGS',
  FISH      = 'FISH',
  SHELLFISH = 'SHELLFISH',
  SOY       = 'SOY',
  GLUTEN    = 'GLUTEN',
  SESAME    = 'SESAME',
}

/** Same limit as the API (ALLERGY_NOTE_MAX_LENGTH). */
export const ALLERGY_NOTE_MAX_LENGTH = 200;

// Fitness plan — see apps/api/src/modules/fitness-plan

export enum Sex {
  MALE        = 'MALE',
  FEMALE      = 'FEMALE',
  UNSPECIFIED = 'UNSPECIFIED',
}

export enum UnitSystem {
  METRIC   = 'METRIC',
  IMPERIAL = 'IMPERIAL',
}

export enum GoalPace {
  STEADY   = 'STEADY',
  BALANCED = 'BALANCED',
  FAST     = 'FAST',
}

export enum FitnessDirection {
  LOSS     = 'LOSS',
  GAIN     = 'GAIN',
  MAINTAIN = 'MAINTAIN',
}

export enum PaceUnavailableReason {
  UNDER_18           = 'UNDER_18',
  HEALTH_CAUTION     = 'HEALTH_CAUTION',
  SAFE_LIMIT_REACHED = 'SAFE_LIMIT_REACHED',
}

export enum BadgeCategory {
  CONSISTENCY = 'CONSISTENCY',
  LOYALTY     = 'LOYALTY',
  STRENGTH    = 'STRENGTH',
}

export enum BadgeTier {
  GOLD   = 'GOLD',
  SILVER = 'SILVER',
  BRONZE = 'BRONZE',
}

export enum BadgeRarity {
  EPIC      = 'EPIC',
  LEGENDARY = 'LEGENDARY',
}

/** Permission keys the app checks to show or hide tools. The API enforces them; this only shapes the UI. */
export enum Permission {
  MEMBERS_VIEW         = 'members.view',
  MEMBERS_DETAILS      = 'members.details',
  MEMBERS_CREATE       = 'members.create',
  MEMBERS_RENEW        = 'members.renew',
  MEMBERS_SUSPEND      = 'members.suspend',
  CHECKINS_VIEW        = 'checkins.view',
  CHECKINS_MANAGE      = 'checkins.manage',
  ANNOUNCEMENTS_MANAGE = 'announcements.manage',
  CHAT_MANAGE          = 'chat.manage',
  CHAT_CHANNELS_MANAGE = 'chat.channels.manage',
  PLANS_VIEW           = 'plans.view',
  LEADERBOARD_REVIEW   = 'leaderboard.review',
  LEADERBOARD_MANAGE   = 'leaderboard.manage',
  BADGES_AWARD         = 'badges.award',
  REPORTS_VIEW         = 'reports.view',
  INSIGHTS_QUERY       = 'insights.query',
}

/** Not a stored role: in the token of anyone with a membership at the gym. */
export const MEMBER_ROLE = 'MEMBER';

export enum MemberStatus {
  ACTIVE    = 'ACTIVE',
  INACTIVE  = 'INACTIVE',
  EXPIRED   = 'EXPIRED',
  SUSPENDED = 'SUSPENDED',
  DELETED   = 'DELETED',
}

// Error codes the check-in endpoint returns (apps/api/src/modules/check-ins/application/use-cases/check-in.use-case.ts)
export enum CheckInErrorCode {
  ALREADY_CHECKED_IN = 'ALREADY_CHECKED_IN',
  MEMBERSHIP_EXPIRED = 'MEMBERSHIP_EXPIRED',
  MEMBER_NOT_ACTIVE  = 'MEMBER_NOT_ACTIVE',
  MEMBER_NOT_FOUND   = 'MEMBER_NOT_FOUND',
}

// Error codes POST /gyms/:gymId/members/:id/renew returns (apps/api/src/modules/renewals/application/use-cases/renew-membership.use-case.ts)
export enum RenewalErrorCode {
  MISSING_PLAN_ID = 'MISSING_PLAN_ID',
  PLAN_NOT_FOUND  = 'PLAN_NOT_FOUND',
}

// Error codes for creating and editing announcements (apps/api/src/common/enums/announcement-error-code.enum.ts)
export enum AnnouncementErrorCode {
  ANNOUNCEMENT_EXPIRY_IN_PAST        = 'ANNOUNCEMENT_EXPIRY_IN_PAST',
  ANNOUNCEMENT_EXPIRY_BEFORE_PUBLISH = 'ANNOUNCEMENT_EXPIRY_BEFORE_PUBLISH',
}

// Values of `primaryMuscle` on GET /exercise-library (apps/api/src/common/enums/library-muscle.enum.ts)
export enum LibraryMuscle {
  ABDOMINALS  = 'abdominals',
  ABDUCTORS   = 'abductors',
  ADDUCTORS   = 'adductors',
  BICEPS      = 'biceps',
  CALVES      = 'calves',
  CHEST       = 'chest',
  FOREARMS    = 'forearms',
  GLUTES      = 'glutes',
  HAMSTRINGS  = 'hamstrings',
  LATS        = 'lats',
  LOWER_BACK  = 'lower back',
  MIDDLE_BACK = 'middle back',
  NECK        = 'neck',
  QUADRICEPS  = 'quadriceps',
  SHOULDERS   = 'shoulders',
  TRAPS       = 'traps',
  TRICEPS     = 'triceps',
}

// Error codes the workout-routines endpoints return (apps/api/src/modules/workouts/application/use-cases)
// Staff actions on a member (apps/api members module)
export enum MemberErrorCode {
  /** Reactivate refused: the expiry date has passed, so the membership comes back through a renewal. */
  MEMBERSHIP_EXPIRED = 'MEMBERSHIP_EXPIRED',
}

// A member deleting their own account (apps/api/src/modules/members/application/use-cases/delete-my-account.use-case.ts)
export enum DeleteAccountErrorCode {
  INVALID_PASSWORD = 'INVALID_PASSWORD',
  /** Not a member here, or the member side is already deleted. */
  MEMBER_NOT_FOUND = 'MEMBER_NOT_FOUND',
}

export enum RoutineErrorCode {
  UNKNOWN_EXERCISE      = 'UNKNOWN_EXERCISE',
  ROUTINE_NAME_REQUIRED = 'ROUTINE_NAME_REQUIRED',
  ROUTINE_LIMIT_REACHED = 'ROUTINE_LIMIT_REACHED',
  ROUTINE_NOT_FOUND     = 'ROUTINE_NOT_FOUND',
}

// Error codes the workout-sessions endpoints return (apps/api/src/modules/workouts/application/use-cases)
export enum SessionErrorCode {
  SESSION_NOT_FOUND     = 'SESSION_NOT_FOUND',
  /** 409: a retry raced another save of the same workout that isn't visible yet. Retry shortly. */
  SESSION_SAVE_CONFLICT = 'SESSION_SAVE_CONFLICT',
}

// What POST /auth/resolve-code found (apps/api/src/modules/identity/application/use-cases/resolve-code.use-case.ts)
export enum ResolvedCodeType {
  GYM          = 'GYM',
  /** An organisation's slug: owners sign in on the web, not in the app. */
  ORGANIZATION = 'ORGANIZATION',
}

// Sign-in and activation (apps/api/src/modules/identity/domain/errors)
export enum AuthErrorCode {
  INVALID_CREDENTIALS  = 'INVALID_CREDENTIALS',
  MEMBERSHIP_SUSPENDED = 'MEMBERSHIP_SUSPENDED',
  /** Gym sign-in with a code that isn't a gym's. */
  GYM_CODE_NOT_FOUND   = 'GYM_CODE_NOT_FOUND',
  /** An activation link that was already used or has expired. */
  TOKEN_INVALID        = 'TOKEN_INVALID',
}

// Any endpoint's invalid request body (apps/api/src/common/pipes/app-validation.pipe.ts, 400)
export enum ValidationErrorCode {
  VALIDATION_FAILED = 'VALIDATION_FAILED',
}

// A refused session (apps/api/src/common/enums/session-error-code.enum.ts)
export enum AuthSessionErrorCode {
  /** 401: the member was suspended or removed, or the staff account ended. Refresh is refused too: sign out. */
  SESSION_ENDED = 'SESSION_ENDED',
}

// Error codes the app raises itself (src/services/api.ts), not the API
export enum ClientErrorCode {
  /** The server didn't answer in time. Retryable, like being offline, but told apart from a failed connection. */
  REQUEST_TIMEOUT = 'REQUEST_TIMEOUT',
}

// Progressive overload (apps/api/src/common/enums/progressive-overload.enum.ts)
export enum OverloadResult {
  /** First time (or switched between reps and time): nothing like-for-like to compare. */
  BASELINE     = 'BASELINE',
  IMPROVED     = 'IMPROVED',
  NOT_IMPROVED = 'NOT_IMPROVED',
}

export enum OverloadKind {
  /** Heaviest weight went up with at least as many reps (kg). */
  WEIGHT   = 'WEIGHT',
  /** Total weight × reps went up (kg). */
  VOLUME   = 'VOLUME',
  /** Bodyweight exercise: total reps went up. */
  REPS     = 'REPS',
  /** Timed exercise: total seconds went up. */
  DURATION = 'DURATION',
}

// Error codes the food-log endpoints return (apps/api/src/modules/ai/application/use-cases)
export enum FoodLogErrorCode {
  FOOD_LOG_DATE_OUT_OF_RANGE = 'FOOD_LOG_DATE_OUT_OF_RANGE',
  FOOD_LOG_TOO_OLD           = 'FOOD_LOG_TOO_OLD',
  FOOD_LOG_NOT_FOUND         = 'FOOD_LOG_NOT_FOUND',
  FOOD_LOG_PHOTO_NOT_ALLOWED = 'FOOD_LOG_PHOTO_NOT_ALLOWED',
}

// Status of a logged day on the progress calendar (apps/api/src/common/enums/nutrition-day-status.enum.ts)
export enum NutritionDayStatus {
  /** Calories within the tolerance and protein at or above its minimum. */
  ON_TARGET  = 'ON_TARGET',
  /** One of the two hit. */
  ALMOST     = 'ALMOST',
  OFF_TARGET = 'OFF_TARGET',
  /** No plan was active that day, so there was nothing to compare with. */
  NO_TARGET  = 'NO_TARGET',
  /** Meals were logged but none has a calorie estimate, so the day can't be judged. */
  INCOMPLETE = 'INCOMPLETE',
}

// Error codes the deload-weeks endpoints return (apps/api/src/modules/workouts/application/use-cases/deload-weeks.use-case.ts)
export enum DeloadErrorCode {
  /** One deload week in any 4. */
  DELOAD_LIMIT_REACHED    = 'DELOAD_LIMIT_REACHED',
  /** Unmarking, but the week isn't a deload week. */
  DELOAD_WEEK_NOT_FOUND   = 'DELOAD_WEEK_NOT_FOUND',
  /** Marking a week other than this or last week, or unmarking one other than this week (the screen was stale). */
  DELOAD_WEEK_NOT_ALLOWED = 'DELOAD_WEEK_NOT_ALLOWED',
}

// Badge rules the app explains (apps/api/src/common/enums/badge-criteria-type.enum.ts). A subset: other values
// can arrive and are shown without a rule line.
export enum BadgeCriteriaType {
  NUTRITION_MONTHS = 'NUTRITION_MONTHS',
  OVERLOAD_WEEKS   = 'OVERLOAD_WEEKS',
}

// Why a chat message is reported (apps/api/src/common/enums/report-reason.enum.ts)
export enum ReportReason {
  SPAM       = 'SPAM',
  HARASSMENT = 'HARASSMENT',
  HATE       = 'HATE',
  SEXUAL     = 'SEXUAL',
  VIOLENCE   = 'VIOLENCE',
  OTHER      = 'OTHER',
}

// Error codes the chat safety endpoints and message.send return (apps/api/src/modules/chat)
export enum ChatSafetyErrorCode {
  COMMUNITY_RULES_NOT_ACCEPTED = 'COMMUNITY_RULES_NOT_ACCEPTED',
  RULES_OUTDATED               = 'RULES_OUTDATED',
  MESSAGE_NOT_FOUND            = 'MESSAGE_NOT_FOUND',
  CANNOT_REPORT_OWN            = 'CANNOT_REPORT_OWN',
}

// Other codes a message.send ack can carry (apps/api/src/modules/chat: send-message.use-case.ts, chat-rate-limits.ts,
// socket-validation.pipe.ts, and the subscription guard). Rules, archived and membership codes are in the enums above.
export enum ChatSendErrorCode {
  CHAT_RATE_LIMITED      = 'CHAT_RATE_LIMITED',
  MEMBERSHIP_NOT_ACTIVE  = 'MEMBERSHIP_NOT_ACTIVE',
  REPLY_TARGET_NOT_FOUND = 'REPLY_TARGET_NOT_FOUND',
  VALIDATION_FAILED      = 'VALIDATION_FAILED',
  SUBSCRIPTION_INACTIVE  = 'SUBSCRIPTION_INACTIVE',
}

// A request to join a channel that needs staff approval (apps/api/src/common/enums)
export enum JoinRequestStatus {
  PENDING  = 'PENDING',
  APPROVED = 'APPROVED',
  DECLINED = 'DECLINED',
}

// Error codes the channel endpoints and socket acks return (apps/api/src/modules/chat)
export enum ChannelErrorCode {
  CHANNEL_NOT_FOUND       = 'CHANNEL_NOT_FOUND',
  CHANNEL_ARCHIVED        = 'CHANNEL_ARCHIVED',
  NOT_CONVERSATION_MEMBER = 'NOT_CONVERSATION_MEMBER',
  JOIN_REQUEST_NOT_FOUND  = 'JOIN_REQUEST_NOT_FOUND',
  CONVERSATION_NOT_FOUND  = 'CONVERSATION_NOT_FOUND',
}

// AI coach chat (apps/api/src/modules/ai, ai_coach_messages.role)
export enum AiCoachRole {
  USER      = 'USER',
  ASSISTANT = 'ASSISTANT',
}

// ai_usage_log feature keys the app reads from GET …/ai/usage
export enum AiFeatureKey {
  COACH_CHAT = 'coach_chat',
}

// The refusal every member write returns while the membership isn't ACTIVE: an expired membership is read-only
// (apps/api/src/common/enums/membership-access-error-code.enum.ts)
export enum MembershipAccessErrorCode {
  MEMBERSHIP_NOT_ACTIVE = 'MEMBERSHIP_NOT_ACTIVE',
}

// Error codes every member AI endpoint can return (apps/api/src/common/enums/member-ai-error-code.enum.ts)
export enum MemberAiErrorCode {
  MEMBERSHIP_NOT_ACTIVE     = 'MEMBERSHIP_NOT_ACTIVE',
  MEMBER_AI_LIMIT_REACHED   = 'MEMBER_AI_LIMIT_REACHED',
  GYM_AI_ALLOWANCE_EXCEEDED = 'GYM_AI_ALLOWANCE_EXCEEDED',
}

// Error codes only the AI coach endpoints return (plus MemberAiErrorCode)
export enum AiCoachErrorCode {
  COACH_CONVERSATION_NOT_FOUND = 'COACH_CONVERSATION_NOT_FOUND',
  RATE_LIMITED                 = 'RATE_LIMITED',
  AI_COACH_UNAVAILABLE         = 'AI_COACH_UNAVAILABLE',
}
