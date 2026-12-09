/**
 * Build-time configuration, read in one place.
 *
 * Expo inlines EXPO_PUBLIC_* when the bundle is built (from .env locally, from the EAS
 * profile or EAS environment variables in cloud builds), so each variable must be read with
 * its literal `process.env.EXPO_PUBLIC_…` name.
 *
 * Development builds fall back to the local stack. A release build with a missing or invalid
 * value never falls back to localhost: `ENV_PROBLEMS` lists what is wrong and the root layout
 * shows a configuration error screen instead of starting the app.
 */

const DEV_DEFAULTS = {
  apiUrl: 'http://localhost:9001/api/v1',
  landingUrl: 'http://localhost:9004',
};

const problems: string[] = [];

function readUrl(name: string, value: string | undefined, devDefault: string): string {
  const url = value?.trim().replace(/\/+$/, '') ?? '';
  if (!url) {
    if (__DEV__) return devDefault;
    problems.push(`${name} is not set`);
    return '';
  }
  // Release builds talk to Cloudflare over TLS only; this also catches REPLACE_WITH_… placeholders.
  const pattern = __DEV__ ? /^https?:\/\/[^/\s]+/ : /^https:\/\/[^/\s]+/;
  if (!pattern.test(url)) {
    problems.push(`${name} is not a valid ${__DEV__ ? '' : 'https '}URL: ${url}`);
    return '';
  }
  return url;
}

/** REST base URL including the prefix, e.g. https://api.example.com/api/v1. */
export const API_URL = readUrl('EXPO_PUBLIC_API_URL', process.env.EXPO_PUBLIC_API_URL, DEV_DEFAULTS.apiUrl);

/** Server root for Socket.IO (the REST prefix stripped), e.g. https://api.example.com. */
export const API_ORIGIN = API_URL.match(/^https?:\/\/[^/]+/)?.[0] ?? '';

/** Landing site, for the Terms and Privacy links. */
export const LANDING_URL = readUrl(
  'EXPO_PUBLIC_LANDING_URL',
  process.env.EXPO_PUBLIC_LANDING_URL,
  DEV_DEFAULTS.landingUrl,
);

/** Error reporting. Optional: unset means Sentry stays off. */
export const SENTRY_DSN = process.env.EXPO_PUBLIC_SENTRY_DSN?.trim() ?? '';
export const SENTRY_ENVIRONMENT =
  process.env.EXPO_PUBLIC_SENTRY_ENVIRONMENT?.trim() || (__DEV__ ? 'development' : 'production');

/** Empty when the build is configured correctly. */
export const ENV_PROBLEMS: readonly string[] = problems;
