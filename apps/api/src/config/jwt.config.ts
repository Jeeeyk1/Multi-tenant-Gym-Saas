import { registerAs } from '@nestjs/config';

export const jwtConfig = registerAs('jwt', () => ({
  /** Gym and organization access tokens (aud "app"). */
  accessSecret: process.env.JWT_SECRET,
  accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN ?? '15m',
  refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN ?? '7d',
  /** System admin tokens (aud "admin" and "admin-mfa"). Never the same value as JWT_SECRET. */
  adminSecret: process.env.JWT_ADMIN_SECRET,
  adminExpiresIn: process.env.JWT_ADMIN_EXPIRES_IN ?? '1h',
  /** `iss` on every token we sign; verification requires it. */
  issuer: process.env.JWT_ISSUER ?? 'gym-saas-api',
}));
