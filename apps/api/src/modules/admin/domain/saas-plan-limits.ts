/**
 * Limits for the subscription plans shown on the landing page (saas_plans). The text columns are unbounded, so these
 * keep a plan readable on the pricing page; the number limits stay inside numeric(10,2) and int4.
 */
export const SAAS_PLAN_NAME_MAX_LENGTH = 100;
export const SAAS_PLAN_DESCRIPTION_MAX_LENGTH = 500;
export const SAAS_PLAN_MAX_FEATURES = 30;
export const SAAS_PLAN_FEATURE_MAX_LENGTH = 200;
/** Well above any plan price, and inside price_monthly / price_yearly (numeric(10,2), below 100,000,000). */
export const SAAS_PLAN_MAX_PRICE = 10_000_000;
export const SAAS_PLAN_MAX_MEMBER_LIMIT = 1_000_000;
export const SAAS_PLAN_MAX_SORT_ORDER = 1000;
