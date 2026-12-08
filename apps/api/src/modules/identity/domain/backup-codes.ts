import { randomInt } from 'node:crypto';

export const BACKUP_CODE_COUNT = 10;
// No 0/o, 1/l/i, so a code read off paper types back correctly. 31 symbols × 12 = ~59 bits each.
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const GROUPS = 3;
const GROUP_LENGTH = 4;

/** Ten single-use recovery codes, shown to the admin once, e.g. `k7mq-2xzr-p9tf`. */
export function generateBackupCodes(count = BACKUP_CODE_COUNT): string[] {
  return Array.from({ length: count }, () =>
    Array.from({ length: GROUPS }, () =>
      Array.from({ length: GROUP_LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join(''),
    ).join('-'),
  );
}

/** What is hashed and compared: lower case, no spaces or dashes. */
export function normaliseBackupCode(input: string): string {
  return input.toLowerCase().replace(/[\s-]/g, '');
}
