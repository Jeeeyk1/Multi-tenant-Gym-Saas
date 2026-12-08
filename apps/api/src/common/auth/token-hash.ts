import { createHash, randomBytes } from 'node:crypto';

/**
 * Opaque tokens we hand out (refresh tokens, invite / activation and password reset links) are
 * stored only as a SHA-256 hex digest. The raw value exists in memory and in the response or
 * email that carries it, never in the database. Lookups hash the presented value and compare.
 *
 * Must stay byte-for-byte equal to `encode(sha256(convert_to(token, 'UTF8')), 'hex')` in Postgres,
 * which migration 0066 used to convert the links that were already sent.
 */
export function hashToken(raw: string): string {
  return createHash('sha256').update(raw, 'utf8').digest('hex');
}

export interface IssuedToken {
  /** Goes to the client (response body or email link). Never persisted. */
  raw: string;
  /** Goes to the database. */
  hash: string;
}

/** A random token and its hash. `bytes` of entropy, hex encoded. */
export function issueToken(bytes: number): IssuedToken {
  const raw = randomBytes(bytes).toString('hex');
  return { raw, hash: hashToken(raw) };
}

/** Invite, activation and password reset links: 32 random bytes. */
export function issueOneTimeToken(): IssuedToken {
  return issueToken(32);
}
