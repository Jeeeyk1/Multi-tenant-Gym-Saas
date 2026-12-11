/** Mirrors apps/api/src/modules/identity/presentation/dto/password-rules.ts. */
export const PASSWORD_MIN_LENGTH = 8;
/** bcrypt only uses the first 72 bytes, so the API refuses longer passwords. */
export const PASSWORD_MAX_LENGTH = 72;
