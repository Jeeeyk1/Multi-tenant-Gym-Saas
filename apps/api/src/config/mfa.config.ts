import { registerAs } from '@nestjs/config';

/** Decodes MFA_ENCRYPTION_KEY; config validation runs it at boot so a bad key fails fast. */
export function decodeMfaKey(base64: string | undefined): Buffer {
  const key = Buffer.from(base64 ?? '', 'base64');
  if (key.length !== 32) throw new Error('MFA_ENCRYPTION_KEY must be 32 bytes, base64 encoded');
  return key;
}

export const mfaConfig = registerAs('mfa', () => ({
  /** 32 bytes, base64. Encrypts admin TOTP secrets at rest (AES-256-GCM). */
  encryptionKey: process.env.MFA_ENCRYPTION_KEY,
  /** Name the authenticator app shows next to the code. */
  issuer: process.env.MFA_ISSUER ?? 'VerSolutions',
}));
