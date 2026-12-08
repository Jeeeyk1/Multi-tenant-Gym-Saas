/**
 * Sentry settings shared by the browser, Node and edge runtimes of this app. Sentry stays off
 * unless NEXT_PUBLIC_SENTRY_DSN is set at build time (the DSN is public by design: it only
 * allows sending events), so local dev and CI are unchanged.
 */
const SENSITIVE_KEY = /pass(word)?|secret|token|authorization|cookie|api[-_]?key|otp|mfa|code/i;

function scrubQuery(url: string): string {
  const index = url.indexOf('?');
  if (index === -1) return url;
  const query = url
    .slice(index + 1)
    .split('&')
    .map((pair) => (SENSITIVE_KEY.test(pair.split('=')[0] ?? '') ? `${pair.split('=')[0]}=[Filtered]` : pair))
    .join('&');
  return `${url.slice(0, index)}?${query}`;
}

interface ScrubbableEvent {
  request?: { url?: string; cookies?: unknown; headers?: Record<string, string>; data?: unknown };
  user?: { id?: string | number };
  breadcrumbs?: { data?: Record<string, unknown> }[];
}

/** Drops cookies, credential headers, request bodies and sensitive query values. */
export function scrubEvent<T extends ScrubbableEvent>(event: T): T {
  if (event.request) {
    delete event.request.cookies;
    delete event.request.data;
    if (event.request.url) event.request.url = scrubQuery(event.request.url);
    if (event.request.headers) {
      event.request.headers = Object.fromEntries(
        Object.entries(event.request.headers).filter(([name]) => !SENSITIVE_KEY.test(name)),
      );
    }
  }
  if (event.user) event.user = event.user.id === undefined ? undefined : { id: event.user.id };
  event.breadcrumbs?.forEach((crumb) => {
    if (typeof crumb.data?.url === 'string') crumb.data.url = scrubQuery(crumb.data.url);
  });
  return event;
}

export function sentryOptions() {
  const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN?.trim();
  if (!dsn) return null;
  return {
    dsn,
    environment: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT?.trim() || process.env.NODE_ENV,
    tracesSampleRate: 0,
    // SDK v11 replaced sendDefaultPii with per-category switches: no user fields, cookies,
    // bodies or local variables.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpBodies: [],
      stackFrameVariables: false,
    },
    beforeSend: scrubEvent,
  };
}
