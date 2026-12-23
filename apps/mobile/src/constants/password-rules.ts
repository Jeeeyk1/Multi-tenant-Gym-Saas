/** Mirrors apps/api/src/modules/identity/presentation/dto/password-rules.ts. */
export const PASSWORD_MIN_LENGTH = 8;
/** bcrypt only uses the first 72 bytes, so the API refuses longer passwords. */
export const PASSWORD_MAX_LENGTH = 72;

/** bcrypt's limit in UTF-8 bytes: accented letters and emoji count as more than one. */
export const PASSWORD_MAX_BYTES = 72;

/** UTF-8 length of `value`, without relying on TextEncoder. */
export function utf8ByteLength(value: string): number {
  let bytes = 0;
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return bytes;
}
