import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Secret, TOTP } from 'otpauth';
import * as QRCode from 'qrcode';

// Authenticator app defaults (Google Authenticator, 1Password, Authy, Microsoft Authenticator).
const PERIOD_SECONDS = 30;
const DIGITS = 6;
const ALGORITHM = 'SHA1';
const SECRET_BYTES = 20;
/** Accept the previous and next 30-second code too, for clock drift. */
const WINDOW_STEPS = 1;

export interface TotpEnrolment {
  /** Base32, for typing into the app by hand. */
  secret: string;
  otpauthUrl: string;
  qrCodeDataUrl: string;
}

/** The TOTP library and QR rendering, kept behind one adapter. */
@Injectable()
export class TotpAdapter {
  constructor(private readonly config: ConfigService) {}

  createSecret(): string {
    return new Secret({ size: SECRET_BYTES }).base32;
  }

  async enrolment(secret: string, accountLabel: string): Promise<TotpEnrolment> {
    const otpauthUrl = this.totp(secret, accountLabel).toString();
    const qrCodeDataUrl = await QRCode.toDataURL(otpauthUrl, { margin: 1, width: 240 });
    return { secret, otpauthUrl, qrCodeDataUrl };
  }

  /**
   * The 30-second time step the code belongs to, or null when it doesn't match.
   * A step at or before `afterStep` (the last accepted one) is refused, so a code works once.
   */
  matchStep(secret: string, code: string, afterStep: number | null, now = Date.now()): number | null {
    const delta = this.totp(secret).validate({ token: code, timestamp: now, window: WINDOW_STEPS });
    if (delta === null) return null;
    const step = Math.floor(now / 1000 / PERIOD_SECONDS) + delta;
    if (afterStep !== null && step <= afterStep) return null;
    return step;
  }

  private totp(secret: string, label = 'admin'): TOTP {
    return new TOTP({
      issuer: this.config.getOrThrow<string>('mfa.issuer'),
      label,
      algorithm: ALGORITHM,
      digits: DIGITS,
      period: PERIOD_SECONDS,
      secret: Secret.fromBase32(secret),
    });
  }
}
