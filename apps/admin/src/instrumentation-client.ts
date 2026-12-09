import * as Sentry from '@sentry/nextjs';
import { sentryOptions } from './lib/sentry-options';

// Browser. Off unless NEXT_PUBLIC_SENTRY_DSN was set when the app was built.
const options = sentryOptions();
if (options) Sentry.init(options);
