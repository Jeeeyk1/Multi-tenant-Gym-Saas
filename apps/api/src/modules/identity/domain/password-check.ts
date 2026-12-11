import * as bcrypt from 'bcrypt';

/**
 * A bcrypt hash (cost 12, like real ones) of a random value nobody knows. Compared against when
 * there is no account or no password, so a sign-in for an unknown email takes as long as a wrong
 * password and the timing doesn't reveal which emails have accounts.
 */
const DUMMY_PASSWORD_HASH = '$2b$12$hz00eW.2/ZAsx3LSLO8q.OJUI8EZeY6S33p6Oj5fsZbzH.YAvMGe.'; // gitleaks:allow (hash of an unknown random value)

/**
 * Checks `password` against `hash`, spending the same bcrypt time when there is no hash.
 * Always false without a hash.
 */
export async function passwordMatches(password: string, hash: string | null | undefined): Promise<boolean> {
  if (!hash) {
    await bcrypt.compare(password, DUMMY_PASSWORD_HASH);
    return false;
  }
  return bcrypt.compare(password, hash);
}
