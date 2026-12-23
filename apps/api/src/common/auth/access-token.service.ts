import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { TokenAudience } from '../enums';
import type { AdminMfaTokenPayload, AuthenticatedUser, SystemAdminAuthUser } from '../types/auth.types';

const ALGORITHM = 'HS256';
/** The admin password step is valid this long before the authenticator code must be entered. */
const ADMIN_MFA_EXPIRES_IN = '5m';
const REGISTERED_CLAIMS = ['aud', 'iss', 'exp', 'iat', 'nbf'] as const;
const APP_TOKEN_TYPES: ReadonlySet<string> = new Set(['gym', 'org']);

/** Thrown for any token that fails verification, has the wrong audience, or the wrong `type`. */
export class AccessTokenRejectedError extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = 'AccessTokenRejectedError';
  }
}

/**
 * The only place access tokens are signed and verified. Each audience has its own secret and
 * verify method, every token carries `iss` and `aud`, and verification pins HS256, so a token
 * minted for one surface can't be used on another:
 *
 * - user tokens (gym, org): JWT_SECRET, aud "app"
 * - admin tokens: JWT_ADMIN_SECRET, aud "admin"
 * - admin MFA step tokens: JWT_ADMIN_SECRET, aud "admin-mfa", 5 minutes
 */
@Injectable()
export class AccessTokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  signUser(payload: AuthenticatedUser): string {
    return this.jwt.sign(stripClaims(payload), {
      secret: this.userSecret(),
      expiresIn: this.config.getOrThrow<string>('jwt.accessExpiresIn'),
      audience: TokenAudience.APP,
      issuer: this.issuer(),
      algorithm: ALGORITHM,
    });
  }

  /** A gym or org token. Anything else (admin tokens included) throws AccessTokenRejectedError. */
  verifyUser(token: string): AuthenticatedUser {
    const payload = this.verify<AuthenticatedUser>(token, this.userSecret(), TokenAudience.APP);
    if (!APP_TOKEN_TYPES.has(payload.type)) throw new AccessTokenRejectedError('Not a user token');
    return payload;
  }

  signAdmin(payload: SystemAdminAuthUser): string {
    return this.jwt.sign(stripClaims(payload), {
      secret: this.adminSecret(),
      expiresIn: this.config.getOrThrow<string>('jwt.adminExpiresIn'),
      audience: TokenAudience.ADMIN,
      issuer: this.issuer(),
      algorithm: ALGORITHM,
    });
  }

  verifyAdmin(token: string): SystemAdminAuthUser {
    const payload = this.verify<SystemAdminAuthUser>(token, this.adminSecret(), TokenAudience.ADMIN);
    if (payload.type !== 'system_admin') throw new AccessTokenRejectedError('Not an admin token');
    return payload;
  }

  /** Proves the admin passed the password step. Only the MFA routes accept it. */
  signAdminMfa(adminId: string, sessionVersion: number): string {
    const payload: AdminMfaTokenPayload = { sub: adminId, type: 'admin_mfa', sessionVersion };
    return this.jwt.sign(payload, {
      secret: this.adminSecret(),
      expiresIn: ADMIN_MFA_EXPIRES_IN,
      audience: TokenAudience.ADMIN_MFA,
      issuer: this.issuer(),
      algorithm: ALGORITHM,
    });
  }

  verifyAdminMfa(token: string): AdminMfaTokenPayload {
    const payload = this.verify<AdminMfaTokenPayload>(token, this.adminSecret(), TokenAudience.ADMIN_MFA);
    if (payload.type !== 'admin_mfa') throw new AccessTokenRejectedError('Not an admin MFA token');
    return payload;
  }

  private verify<T extends object>(token: string, secret: string, audience: TokenAudience): T {
    try {
      return this.jwt.verify<T>(token, { secret, audience, issuer: this.issuer(), algorithms: [ALGORITHM] });
    } catch (err) {
      throw new AccessTokenRejectedError((err as Error).message);
    }
  }

  private userSecret(): string {
    return this.config.getOrThrow<string>('jwt.accessSecret');
  }

  private adminSecret(): string {
    return this.config.getOrThrow<string>('jwt.adminSecret');
  }

  private issuer(): string {
    return this.config.getOrThrow<string>('jwt.issuer');
  }
}

/**
 * Registered claims come from the sign options. A payload that was itself read from a token
 * (e.g. re-signed after a refresh) would carry old ones, and jsonwebtoken refuses `aud`/`iss`
 * in both places.
 */
function stripClaims<T extends object>(payload: T): T {
  const copy = { ...payload } as Record<string, unknown>;
  for (const claim of REGISTERED_CLAIMS) delete copy[claim];
  return copy as T;
}
