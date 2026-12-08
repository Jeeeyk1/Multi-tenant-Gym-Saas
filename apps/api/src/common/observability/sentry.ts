import * as Sentry from '@sentry/nestjs';
import type { Event as SentryEvent } from '@sentry/nestjs';

type SentryOptions = NonNullable<Parameters<typeof Sentry.init>[0]>;

/** Keys whose values never leave the server: headers, body fields, query parameters. */
const SENSITIVE_KEY = /pass(word)?|secret|token|authorization|cookie|api[-_]?key|otp|mfa|totp|backup[-_]?code|pin\b|ssn/i;
/** Auth routes: their bodies are credentials, so none of the body is sent. */
const AUTH_PATH = /\/auth\//i;
const FILTERED = '[Filtered]';
/** The health probe returns 503 every few seconds while a dependency is down; uptime alerts cover it. */
const UNREPORTED_PATH = /\/health\/?$/;
const SAFE_REQUEST_HEADERS = ['accept', 'content-type', 'user-agent', 'x-request-id', 'cf-ray'];

/**
 * Sentry settings from the environment. Returns null (Sentry off) when SENTRY_DSN is unset, so
 * local dev, tests and CI send nothing.
 *
 * Read from process.env rather than ConfigService on purpose: Sentry must start before the Nest
 * app (and the modules it instruments) is created. The same variables are validated by the
 * config schema in app.module.ts.
 */
export function sentryOptionsFromEnv(env: NodeJS.ProcessEnv = process.env): SentryOptions | null {
  const dsn = env.SENTRY_DSN?.trim();
  if (!dsn) return null;
  const tracesSampleRate = Number(env.SENTRY_TRACES_SAMPLE_RATE ?? 0);
  return {
    dsn,
    environment: env.SENTRY_ENVIRONMENT?.trim() || env.NODE_ENV || 'development',
    release: env.SENTRY_RELEASE?.trim() || undefined,
    tracesSampleRate: Number.isFinite(tracesSampleRate) ? tracesSampleRate : 0,
    // SDK v11 replaced `sendDefaultPii` with per-category switches. Collect the least that still
    // explains an error: no user fields, cookies, bodies, AI prompts, DB values or local
    // variables (member health data passes through all of those). Errors carry the request id,
    // which leads to the full log lines.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: { request: { allow: SAFE_REQUEST_HEADERS }, response: false },
      httpBodies: [],
      urlQueryParams: true,
      genAI: { inputs: false, outputs: false },
      mcp: { inputs: false, outputs: false },
      databaseQueryData: false,
      queues: false,
      stackFrameVariables: false,
    },
    beforeSend: (event) => scrubEvent(event),
    beforeSendTransaction: (event) => scrubEvent(event),
  };
}

/** Starts Sentry when SENTRY_DSN is set. Called once from instrument.ts. */
export function initSentry(env: NodeJS.ProcessEnv = process.env): boolean {
  const options = sentryOptionsFromEnv(env);
  if (!options) return false;
  Sentry.init(options);
  return true;
}

export interface ServerErrorContext {
  requestId?: string;
  method: string;
  path: string;
  statusCode: number;
  userId?: string;
  userType?: string;
  gymId?: string;
  organizationId?: string;
}

/**
 * Reports a 5xx to Sentry, tagged with the request id so the event and the log lines can be
 * matched. 4xx are expected outcomes (validation, auth, business rules) and are not reported.
 * Context is passed per event, never set on a shared scope, so concurrent requests can't mix.
 */
export function reportServerError(exception: unknown, context: ServerErrorContext): void {
  if (context.statusCode < 500 || !Sentry.isInitialized()) return;
  if (UNREPORTED_PATH.test(stripQuery(context.path))) return;
  Sentry.captureException(exception, {
    tags: {
      request_id: context.requestId ?? 'none',
      http_method: context.method,
      status_code: String(context.statusCode),
      user_type: context.userType ?? 'anon',
      ...(context.gymId ? { gym_id: context.gymId } : {}),
      ...(context.organizationId ? { organization_id: context.organizationId } : {}),
    },
    user: context.userId ? { id: context.userId } : undefined,
    extra: { path: stripQuery(context.path) },
  });
}

function stripQuery(url: string): string {
  const index = url.indexOf('?');
  return index === -1 ? url : url.slice(0, index);
}

function scrubQueryString(query: string): string {
  return query
    .split('&')
    .map((pair) => {
      const [key] = pair.split('=');
      return SENSITIVE_KEY.test(decodeURIComponent(key ?? '')) ? `${key}=${FILTERED}` : pair;
    })
    .join('&');
}

function scrubUrl(url: string): string {
  const index = url.indexOf('?');
  if (index === -1) return url;
  return `${url.slice(0, index)}?${scrubQueryString(url.slice(index + 1))}`;
}

function scrubValue(value: unknown, depth = 0): unknown {
  if (depth > 8 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((item) => scrubValue(item, depth + 1));
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([key, item]) => [
      key,
      SENSITIVE_KEY.test(key) ? FILTERED : scrubValue(item, depth + 1),
    ]),
  );
}

/**
 * Last line of defence before anything leaves the server: drops cookies, sensitive headers and
 * query parameters, the whole body of auth requests and sensitive keys in any other body or extra.
 */
export function scrubEvent<T extends SentryEvent>(event: T): T {
  const request = event.request;
  if (request) {
    delete request.cookies;
    if (request.headers) {
      request.headers = Object.fromEntries(
        Object.entries(request.headers).filter(([name]) => !SENSITIVE_KEY.test(name)),
      );
    }
    if (typeof request.query_string === 'string') request.query_string = scrubQueryString(request.query_string);
    else if (request.query_string) request.query_string = scrubValue(request.query_string) as typeof request.query_string;
    const isAuthRoute = AUTH_PATH.test(request.url ?? '');
    if (request.url) request.url = scrubUrl(request.url);
    if (request.data !== undefined) request.data = isAuthRoute ? FILTERED : scrubValue(request.data);
  }
  if (event.extra) event.extra = scrubValue(event.extra) as typeof event.extra;
  event.breadcrumbs = event.breadcrumbs?.map((crumb) => {
    const url = crumb.data?.url;
    return typeof url === 'string' ? { ...crumb, data: { ...crumb.data, url: scrubUrl(url) } } : crumb;
  });
  if (event.user) event.user = { id: event.user.id };
  return event;
}
