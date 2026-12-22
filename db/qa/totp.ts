/**
 * totp.ts
 *
 * Authenticator codes for local QA, with the same library and settings as the API's TotpAdapter (otpauth, SHA1,
 * 6 digits, 30 seconds). A Playwright script signing in as the QA admin imports currentTotp and passes it
 * process.env.QA_ADMIN_TOTP_SECRET. Never print the secret or the code.
 */

import { Secret, TOTP } from 'otpauth';

const PERIOD_SECONDS = 30;
/** Same size as the API's TotpAdapter.createSecret. */
const SECRET_BYTES = 20;

function totp(secret: string): TOTP {
  return new TOTP({ secret: Secret.fromBase32(secret), algorithm: 'SHA1', digits: 6, period: PERIOD_SECONDS });
}

/** A new random secret, base32, as the API creates them. */
export function createTotpSecret(): string {
  return new Secret({ size: SECRET_BYTES }).base32;
}

/**
 * The code for `at` (default now). The API accepts each 30-second code once, so a second sign-in within the same
 * step needs `at = Date.now() + 30_000` (the API also accepts the next step, for clock drift).
 */
export function currentTotp(secret: string, at = Date.now()): string {
  if (!secret) throw new Error('No TOTP secret given. Run through db/qa/with-fixture-env.sh after admin-qa.ts create.');
  return totp(secret).generate({ timestamp: at });
}
