// Imported first in main.ts, before anything else, so Sentry is running before the modules it
// instruments load. Does nothing unless SENTRY_DSN is set.
import { initSentry } from './common/observability/sentry';

initSentry();
