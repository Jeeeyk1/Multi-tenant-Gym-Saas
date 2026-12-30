import { integrationTargets } from './test-env';

/**
 * Environment for the app under test, set before AppModule is imported. The app ignores .env files when
 * NODE_ENV is "test" (app.module.ts), so nothing here comes from a developer's real configuration.
 * Secrets are throwaway values; CI may pass its own.
 */
const { databaseUrl, redisUrl, redisKeyPrefix } = integrationTargets();

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = databaseUrl;
process.env.REDIS_URL = redisUrl;
// Runs share Redis db 15; each keeps its keys under its own prefix (test-env.ts).
process.env.REDIS_KEY_PREFIX = redisKeyPrefix;
process.env.API_PREFIX = 'api/v1';
process.env.JWT_SECRET ??= 'a'.repeat(48);
process.env.JWT_ADMIN_SECRET ??= 'b'.repeat(48);
process.env.MFA_ENCRYPTION_KEY ??= Buffer.alloc(32, 1).toString('base64');
process.env.JWT_ACCESS_EXPIRES_IN = '15m';
process.env.JWT_REFRESH_EXPIRES_IN = '7d';
process.env.WEB_URL = 'http://localhost:9002';
/** Lets a test act as the web server forwarding a visitor's IP (rate-limits.int-spec.ts). */
export const INTERNAL_PROXY_SECRET = 'c'.repeat(40);
process.env.INTERNAL_PROXY_SECRET = INTERNAL_PROXY_SECRET;

// Providers are replaced with fakes (support/test-app.ts); these keys only satisfy config validation.
process.env.RESEND_API_KEY = 're_integration_tests';
process.env.CLOUDINARY_CLOUD_NAME = 'integration-tests';
for (const key of ['AI_API_KEY', 'AI_BASE_URL', 'ANTHROPIC_API_KEY', 'GEMINI_API_KEY', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']) {
  delete process.env[key];
}
