/** Largest price a plan can have. Well above any membership price, and inside the price column (numeric(10,2)). */
export const MAX_PLAN_PRICE = 10_000_000;

/** Longest a plan can run: ten years. Longer plans aren't sold, and an expiry date stays a sensible calendar date. */
export const MAX_PLAN_DURATION_DAYS = 3660;

export const PLAN_NAME_MAX_LENGTH = 100;
/** membership_plans.type is varchar(50). */
export const PLAN_TYPE_MAX_LENGTH = 50;
export const PLAN_DESCRIPTION_MAX_LENGTH = 2000;
