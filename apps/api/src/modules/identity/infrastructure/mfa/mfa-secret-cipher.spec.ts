import { randomBytes } from 'node:crypto';
import type { ConfigService } from '@nestjs/config';
import { MfaSecretCipher } from './mfa-secret-cipher';

const makeCipher = (key = randomBytes(32).toString('base64')) =>
  new MfaSecretCipher({ getOrThrow: () => key } as unknown as ConfigService);

describe('MfaSecretCipher', () => {
  const key = randomBytes(32).toString('base64');
  const cipher = makeCipher(key);

  it('round-trips a secret and never stores it in the clear', () => {
    const stored = cipher.encrypt('JBSWY3DPEHPK3PXP');
    expect(stored).toMatch(/^v1:[^:]+:[^:]+:[^:]+$/);
    expect(stored).not.toContain('JBSWY3DPEHPK3PXP');
    expect(cipher.decrypt(stored)).toBe('JBSWY3DPEHPK3PXP');
  });

  it('uses a fresh IV each time', () => {
    expect(cipher.encrypt('same')).not.toBe(cipher.encrypt('same'));
  });

  it('refuses a tampered value', () => {
    const [v, iv, tag, data] = cipher.encrypt('JBSWY3DPEHPK3PXP').split(':');
    const flipped = Buffer.from(data, 'base64');
    flipped[0] ^= 1;
    expect(() => cipher.decrypt([v, iv, tag, flipped.toString('base64')].join(':'))).toThrow();
  });

  it('refuses a value encrypted with another key', () => {
    expect(() => makeCipher().decrypt(cipher.encrypt('x'))).toThrow();
  });

  it('refuses a key that is not 32 bytes', () => {
    expect(() => makeCipher(randomBytes(16).toString('base64')).encrypt('x')).toThrow('32 bytes');
  });
});
