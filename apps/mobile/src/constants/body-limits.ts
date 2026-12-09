/** Same limits as the API's PROFILE_LIMITS and weigh-in DTO; checked here only to give instant feedback. */
export const BODY_LIMITS = { age: [13, 100], heightCm: [120, 230], weightKg: [30, 300] } as const;
