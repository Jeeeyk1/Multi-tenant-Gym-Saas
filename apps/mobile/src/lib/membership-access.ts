/**
 * An expired membership is read-only: the API refuses logging workouts and meals, weigh-ins, PRs, badges and chat
 * writes with MembershipAccessErrorCode.MEMBERSHIP_NOT_ACTIVE (docs/00-product/core-flows.md §13). Reading stays open.
 * The API's own message for that refusal says the same, so screens that show formatApiError need nothing more.
 */
export const MEMBERSHIP_READ_ONLY_MESSAGE = 'Your membership has expired. Renew it at your gym to continue.';
