import * as Sentry from '@sentry/nestjs';
import type { Event } from '@sentry/nestjs';
import { initSentry, reportServerError, scrubEvent, sentryOptionsFromEnv } from './sentry';

jest.mock('@sentry/nestjs', () => ({
  init: jest.fn(),
  isInitialized: jest.fn(() => true),
  captureException: jest.fn(),
}));

describe('sentryOptionsFromEnv', () => {
  it('is off without a DSN, so local dev and CI send nothing', () => {
    expect(sentryOptionsFromEnv({})).toBeNull();
    expect(sentryOptionsFromEnv({ SENTRY_DSN: '  ' })).toBeNull();
    expect(initSentry({})).toBe(false);
    expect(Sentry.init).not.toHaveBeenCalled();
  });

  it('reads environment, release and sample rate, and collects no personal data', () => {
    const options = sentryOptionsFromEnv({
      SENTRY_DSN: 'https://key@o1.ingest.sentry.io/1',
      SENTRY_ENVIRONMENT: 'test',
      SENTRY_RELEASE: 'develop-1a2b3c4',
      SENTRY_TRACES_SAMPLE_RATE: '0.1',
    });

    expect(options).toMatchObject({
      dsn: 'https://key@o1.ingest.sentry.io/1',
      environment: 'test',
      release: 'develop-1a2b3c4',
      tracesSampleRate: 0.1,
      dataCollection: expect.objectContaining({
        userInfo: false,
        cookies: false,
        httpBodies: [],
        databaseQueryData: false,
        stackFrameVariables: false,
        genAI: { inputs: false, outputs: false },
      }),
    });
  });

  it('defaults the environment to NODE_ENV and tracing to off', () => {
    const options = sentryOptionsFromEnv({ SENTRY_DSN: 'https://k@o1.ingest.sentry.io/1', NODE_ENV: 'production' });
    expect(options?.environment).toBe('production');
    expect(options?.tracesSampleRate).toBe(0);
  });
});

describe('scrubEvent', () => {
  it('drops cookies, credentials headers and sensitive query parameters', () => {
    const event = scrubEvent({
      request: {
        url: 'https://api.example.test/api/v1/members?page=2&token=abc',
        cookies: { access_token: 'jwt' },
        headers: { authorization: 'Bearer jwt', cookie: 'a=b', 'user-agent': 'app', 'x-request-id': 'r1' },
        query_string: 'page=2&resetToken=abc',
      },
    } as Event);

    expect(event.request?.cookies).toBeUndefined();
    expect(event.request?.headers).toEqual({ 'user-agent': 'app', 'x-request-id': 'r1' });
    expect(event.request?.query_string).toBe('page=2&resetToken=[Filtered]');
    expect(event.request?.url).toBe('https://api.example.test/api/v1/members?page=2&token=[Filtered]');
  });

  it('drops the whole body of auth requests', () => {
    const event = scrubEvent({
      request: { url: 'https://api.example.test/api/v1/auth/login', data: { email: 'a@b.c', password: 'x' } },
    } as Event);
    expect(event.request?.data).toBe('[Filtered]');
  });

  it('filters sensitive keys in other bodies and extras, and keeps only the user id', () => {
    const event = scrubEvent({
      request: { url: 'https://api.example.test/api/v1/me', data: { name: 'Ana', nested: { refreshToken: 't' } } },
      extra: { apiKey: 'k', path: '/x' },
      user: { id: 'u1', email: 'a@b.c', ip_address: '1.2.3.4' },
    } as Event);

    expect(event.request?.data).toEqual({ name: 'Ana', nested: { refreshToken: '[Filtered]' } });
    expect(event.extra).toEqual({ apiKey: '[Filtered]', path: '/x' });
    expect(event.user).toEqual({ id: 'u1' });
  });

  it('scrubs query strings in breadcrumb URLs', () => {
    const event = scrubEvent({
      breadcrumbs: [{ category: 'http', data: { url: 'https://x.test/cb?code=1&secret=s', method: 'GET' } }],
    } as Event);
    expect(event.breadcrumbs?.[0].data).toEqual({ url: 'https://x.test/cb?code=1&secret=[Filtered]', method: 'GET' });
  });
});

describe('reportServerError', () => {
  beforeEach(() => jest.mocked(Sentry.captureException).mockClear());

  it('reports a 5xx with the request id and tenant tags', () => {
    const error = new Error('boom');
    reportServerError(error, {
      requestId: 'req-1',
      method: 'GET',
      path: '/api/v1/gyms/g1/members?q=ana',
      statusCode: 500,
      userId: 'u1',
      userType: 'gym',
      gymId: 'g1',
    });

    expect(Sentry.captureException).toHaveBeenCalledWith(error, {
      tags: expect.objectContaining({ request_id: 'req-1', status_code: '500', user_type: 'gym', gym_id: 'g1' }),
      user: { id: 'u1' },
      extra: { path: '/api/v1/gyms/g1/members' },
    });
  });

  it('does not report the health probe', () => {
    reportServerError(new Error('db down'), { method: 'GET', path: '/api/v1/health', statusCode: 503 });
    expect(Sentry.captureException).not.toHaveBeenCalled();
  });

  it('ignores 4xx and does nothing when Sentry is off', () => {
    reportServerError(new Error('x'), { method: 'GET', path: '/', statusCode: 404 });
    jest.mocked(Sentry.isInitialized).mockReturnValueOnce(false);
    reportServerError(new Error('x'), { method: 'GET', path: '/', statusCode: 500 });
    expect(Sentry.captureException).not.toHaveBeenCalled();
  });
});
