import { SENTRY_DSN, SENTRY_ENVIRONMENT } from '../constants/env';

const SENSITIVE_QUERY_KEY = /pass(word)?|secret|token|code|otp/i;

function scrubQuery(url: string): string {
  const index = url.indexOf('?');
  if (index === -1) return url;
  const query = url
    .slice(index + 1)
    .split('&')
    .map((pair) => {
      const key = pair.split('=')[0] ?? '';
      return SENSITIVE_QUERY_KEY.test(key) ? `${key}=[Filtered]` : pair;
    })
    .join('&');
  return `${url.slice(0, index)}?${query}`;
}

let started = false;

/**
 * Starts Sentry when EXPO_PUBLIC_SENTRY_DSN was set at build time; otherwise does nothing.
 *
 * The SDK is required lazily, only when enabled: a build without a DSN never touches the
 * Sentry native module, so a dev client built before it was added keeps working.
 */
export function startErrorReporting(): void {
  if (started || !SENTRY_DSN) return;
  started = true;
  // eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-var-requires
  const Sentry = require('@sentry/react-native') as typeof import('@sentry/react-native');
  Sentry.init({
    dsn: SENTRY_DSN,
    environment: SENTRY_ENVIRONMENT,
    sendDefaultPii: false,
    tracesSampleRate: 0,
    // No screenshots or view hierarchy: screens show member names, weights and meals.
    attachScreenshot: false,
    attachViewHierarchy: false,
    beforeSend(event) {
      if (event.user) event.user = event.user.id === undefined ? undefined : { id: event.user.id };
      if (event.request) {
        delete event.request.cookies;
        delete event.request.data;
        delete event.request.headers;
        if (event.request.url) event.request.url = scrubQuery(event.request.url);
      }
      return event;
    },
    beforeBreadcrumb(breadcrumb) {
      const url = breadcrumb.data?.url;
      if (typeof url === 'string') breadcrumb.data = { ...breadcrumb.data, url: scrubQuery(url) };
      return breadcrumb;
    },
  });
}
