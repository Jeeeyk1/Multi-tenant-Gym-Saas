import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Extends app.json (the base config) with values that come from the environment.
 *
 * - APP_BUNDLE_ID: iOS bundle identifier and Android package (default com.gymSaas.mobile).
 *   APP_ANDROID_PACKAGE overrides the Android one if it has to differ (no hyphens allowed).
 *   iOS: ios/ is committed, so after changing it run `npx expo prebuild --platform ios` with the
 *   same value and commit the result; EAS uses the native project as is.
 * - EAS release profiles (test, production) need EXPO_PUBLIC_API_URL and EXPO_PUBLIC_LANDING_URL
 *   as https URLs, set as EAS environment variables. Without them the build stops here instead
 *   of producing an app that can't reach the server.
 * - SENTRY_ORG + SENTRY_PROJECT (+ SENTRY_AUTH_TOKEN as an EAS secret) turn on source map upload.
 */
const DEFAULT_BUNDLE_ID = 'com.gymSaas.mobile';
const RELEASE_PROFILES = ['test', 'test-apk', 'production'];
const REQUIRED_RELEASE_URLS = ['EXPO_PUBLIC_API_URL', 'EXPO_PUBLIC_LANDING_URL'] as const;

function checkReleaseUrls(profile: string | undefined): void {
  if (!profile || !RELEASE_PROFILES.includes(profile)) return;
  const problems = REQUIRED_RELEASE_URLS.filter((name) => !/^https:\/\/[^/\s]+/.test(process.env[name]?.trim() ?? ''));
  if (problems.length > 0) {
    throw new Error(
      `EAS profile "${profile}" needs https URLs for ${problems.join(', ')}. ` +
        'Set them as EAS environment variables for this profile\'s environment (see apps/mobile/README.md).',
    );
  }
}

export default ({ config }: ConfigContext): ExpoConfig => {
  checkReleaseUrls(process.env.EAS_BUILD_PROFILE);

  const bundleId = process.env.APP_BUNDLE_ID?.trim() || DEFAULT_BUNDLE_ID;
  const androidPackage = process.env.APP_ANDROID_PACKAGE?.trim() || bundleId;
  const sentryOrg = process.env.SENTRY_ORG?.trim();
  const sentryProject = process.env.SENTRY_PROJECT?.trim();

  const plugins: ExpoConfig['plugins'] = [...(config.plugins ?? [])];
  if (sentryOrg && sentryProject) {
    plugins.push(['@sentry/react-native/expo', { organization: sentryOrg, project: sentryProject }]);
  }

  return {
    ...config,
    name: config.name ?? 'FitOps',
    slug: config.slug ?? 'gym-saas-mobile',
    ios: { ...config.ios, bundleIdentifier: bundleId },
    android: { ...config.android, package: androidPackage },
    plugins,
  };
};
