import * as Sentry from '@sentry/nextjs';
import { sentryOptions } from './lib/sentry-options';

// Server and edge runtimes. Off unless NEXT_PUBLIC_SENTRY_DSN is set.
export function register() {
  const options = sentryOptions();
  if (options) Sentry.init(options);
}

// Errors thrown while rendering server components, route handlers and middleware.
export const onRequestError = Sentry.captureRequestError;
