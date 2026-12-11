import { randomBytes } from 'node:crypto';
import { e2eTargets, PORTS, URLS } from './env';

/** Shared by the API, web and admin servers of one run, so the visitor-IP forwarding path is exercised. */
const INTERNAL_PROXY_SECRET = randomBytes(32).toString('base64');

/**
 * Environment for each server the suite starts. Secrets are random per run: nothing here is a real credential,
 * and the API runs with NODE_ENV=test so it ignores the developer's .env files (real provider keys included).
 */
export function apiEnv(): Record<string, string> {
  const { databaseUrl, redisUrl } = e2eTargets();
  return {
    NODE_ENV: 'test',
    PORT: String(PORTS.api),
    API_PREFIX: 'api/v1',
    DATABASE_URL: databaseUrl,
    REDIS_URL: redisUrl,
    CORS_ORIGINS: `${URLS.web},${URLS.admin}`,
    JWT_SECRET: randomBytes(48).toString('base64'),
    JWT_ADMIN_SECRET: randomBytes(48).toString('base64'),
    MFA_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
    MFA_ISSUER: 'FitOps e2e',
    // Required to boot. Not a key: emails fail to send, which the flows don't depend on.
    RESEND_API_KEY: 'e2e-no-email',
    // The AI clients refuse to construct without a key. Placeholders, and the text provider points at a closed
    // local port, so a stray AI call fails fast instead of leaving the machine. No flow uses AI.
    AI_API_KEY: 'e2e-no-ai',
    AI_BASE_URL: 'http://127.0.0.1:9/v1',
    ANTHROPIC_API_KEY: 'e2e-no-ai',
    WEB_URL: URLS.web,
    INTERNAL_PROXY_SECRET,
  };
}

/** Compiled into the web bundle at build time (scripts/build-apps.ts) and read at runtime by the server. */
export function webEnv(): Record<string, string> {
  return {
    NEXT_PUBLIC_API_URL: `${URLS.api}/api/v1`,
    API_URL: URLS.api,
    INTERNAL_PROXY_SECRET,
  };
}

export function adminEnv(): Record<string, string> {
  return {
    API_URL: URLS.api,
    CONSOLE_ENV: 'test',
    INTERNAL_PROXY_SECRET,
  };
}
