/**
 * Length caps for sign-in fields, so oversized input is refused before any lookup or hashing.
 *
 * - Tokens are hex: activation, invite and reset links carry 32 random bytes (64 characters), refresh tokens 48
 *   bytes (96). The cap leaves room above both without letting a large body through.
 * - Gym codes are 3–12 upper-case letters and digits (generated codes are 12).
 * - Organization slugs are at most 100 characters (CreateOrganizationDto). The login-page lookup takes either.
 */
export const TOKEN_MAX_LENGTH = 128;
/**
 * Longest password a sign-in form accepts. Only a size cap, so oversized input never reaches bcrypt; the password
 * rules (length, bytes, common passwords) apply where a password is set, not at sign-in.
 */
export const LOGIN_PASSWORD_MAX_LENGTH = 1024;
export const GYM_CODE_MAX_LENGTH = 12;
export const ORG_SLUG_MAX_LENGTH = 100;
export const LOGIN_CODE_MAX_LENGTH = Math.max(GYM_CODE_MAX_LENGTH, ORG_SLUG_MAX_LENGTH);
