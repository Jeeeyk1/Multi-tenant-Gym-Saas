import { registerAs } from '@nestjs/config';

export const appConfig = registerAs('app', () => ({
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: parseInt(process.env.PORT ?? '9001', 10),
  apiPrefix: process.env.API_PREFIX ?? 'api',
  // Allowed browser origins for CORS (HTTP + WebSocket): the real frontend domains (web/admin/landing),
  // comma-separated. Required in production (the config schema refuses to start without it); the local
  // dev ports are the default only outside production.
  corsOrigins: (process.env.CORS_ORIGINS ?? 'http://localhost:9002,http://localhost:9003,http://localhost:9004')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  // Use Cloudflare's CF-Connecting-IP header as the client IP for rate limiting.
  // Only set to true when the API is reachable through Cloudflare alone.
  trustCfConnectingIp: process.env.TRUST_CF_CONNECTING_IP?.toLowerCase() === 'true',
  // Shared with the web and admin servers: proves a request carrying X-FitOps-Client-IP comes from
  // them. Unset or empty → the header is ignored.
  internalProxySecret: process.env.INTERNAL_PROXY_SECRET || undefined,
  // Replies the public landing chat gives per UTC day across all visitors (429 after that).
  landingChatDailyBudget: parseInt(process.env.LANDING_CHAT_DAILY_BUDGET ?? '2000', 10),
  // Sign-up requests accepted per UTC day across all visitors (429 after that). Each one sends an email.
  signupRequestDailyCap: parseInt(process.env.SIGNUP_REQUEST_DAILY_CAP ?? '200', 10),
}));
