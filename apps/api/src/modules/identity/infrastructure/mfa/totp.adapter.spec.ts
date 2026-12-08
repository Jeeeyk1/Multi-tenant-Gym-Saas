import type { ConfigService } from '@nestjs/config';
import { Secret, TOTP } from 'otpauth';
import { TotpAdapter } from './totp.adapter';

const adapter = new TotpAdapter({ getOrThrow: () => 'VerSolutions' } as unknown as ConfigService);
const NOW = 1_800_000_000_000; // ms, start of a 30 s step
const STEP = NOW / 1000 / 30;

function codeAt(secret: string, ms: number): string {
  return new TOTP({ secret: Secret.fromBase32(secret), algorithm: 'SHA1', digits: 6, period: 30 }).generate({ timestamp: ms });
}

describe('TotpAdapter', () => {
  const secret = adapter.createSecret();

  it('creates a base32 secret of 20 bytes', () => {
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);
  });

  it('accepts the current code and returns its time step', () => {
    expect(adapter.matchStep(secret, codeAt(secret, NOW), null, NOW)).toBe(STEP);
  });

  it('accepts one step either side for clock drift, not two', () => {
    expect(adapter.matchStep(secret, codeAt(secret, NOW - 30_000), null, NOW)).toBe(STEP - 1);
    expect(adapter.matchStep(secret, codeAt(secret, NOW + 30_000), null, NOW)).toBe(STEP + 1);
    expect(adapter.matchStep(secret, codeAt(secret, NOW - 60_000), null, NOW)).toBeNull();
  });

  it('refuses a code whose step was already used (replay)', () => {
    const code = codeAt(secret, NOW);
    expect(adapter.matchStep(secret, code, STEP, NOW)).toBeNull();
    expect(adapter.matchStep(secret, codeAt(secret, NOW - 30_000), STEP, NOW)).toBeNull();
    expect(adapter.matchStep(secret, code, STEP - 1, NOW)).toBe(STEP);
  });

  it('refuses a wrong code', () => {
    const wrong = codeAt(secret, NOW) === '000000' ? '111111' : '000000';
    expect(adapter.matchStep(secret, wrong, null, NOW)).toBeNull();
  });

  it('builds an otpauth URL for authenticator apps and a QR code image', async () => {
    const enrolment = await adapter.enrolment(secret, 'admin@example.com');
    expect(enrolment.secret).toBe(secret);
    expect(enrolment.otpauthUrl).toMatch(/^otpauth:\/\/totp\/VerSolutions:admin%40example\.com\?/);
    expect(enrolment.otpauthUrl).toContain(`secret=${secret}`);
    expect(enrolment.otpauthUrl).toContain('algorithm=SHA1');
    expect(enrolment.otpauthUrl).toContain('digits=6');
    expect(enrolment.otpauthUrl).toContain('period=30');
    expect(enrolment.qrCodeDataUrl).toMatch(/^data:image\/png;base64,/);
  });
});
