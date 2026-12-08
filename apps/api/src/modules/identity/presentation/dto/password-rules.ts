/** bcrypt only uses the first 72 bytes, so a longer password would be silently cut. */
export const PASSWORD_MAX_LENGTH = 72;
export const PASSWORD_MIN_LENGTH = 8;
