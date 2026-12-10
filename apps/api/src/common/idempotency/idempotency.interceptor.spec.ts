import { HttpStatus } from '@nestjs/common';
import type { CallHandler, ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { lastValueFrom, of, throwError } from 'rxjs';
import { IdempotencyInterceptor } from './idempotency.interceptor';
import type { RedisService } from '../redis/redis.service';

/** A tiny in-memory stand-in for the three Redis commands the interceptor uses. */
function fakeRedis() {
  const store = new Map<string, string>();
  const client = {
    set: jest.fn(async (key: string, value: string, ...args: unknown[]) => {
      if (args.includes('NX') && store.has(key)) return null;
      store.set(key, value);
      return 'OK';
    }),
    get: jest.fn(async (key: string) => store.get(key) ?? null),
    del: jest.fn(async (key: string) => (store.delete(key) ? 1 : 0)),
  };
  return { store, client, service: { getClient: () => client } as unknown as RedisService };
}

function setup(httpCode?: number) {
  const redis = fakeRedis();
  const reflector = { get: jest.fn(() => httpCode) } as unknown as Reflector;
  const interceptor = new IdempotencyInterceptor(redis.service, reflector);
  const status = jest.fn();
  const context = (headers: Record<string, string>, sub = 'user-1') =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({ headers, method: 'POST', path: '/api/v1/gyms/g1/members/m1/food-logs', user: { sub } }),
        getResponse: () => ({ status }),
      }),
      getHandler: () => () => undefined,
    }) as unknown as ExecutionContext;
  return { redis, interceptor, status, context };
}

const handler = (body: unknown): CallHandler & { handle: jest.Mock } => ({ handle: jest.fn(() => of(body)) });
const run = (interceptor: IdempotencyInterceptor, ctx: ExecutionContext, next: CallHandler) =>
  lastValueFrom(interceptor.intercept(ctx, next));

describe('IdempotencyInterceptor', () => {
  it('runs a request without the header untouched', async () => {
    const { interceptor, context, redis } = setup();
    const next = handler({ id: 'log-1' });
    await expect(run(interceptor, context({}), next)).resolves.toEqual({ id: 'log-1' });
    expect(redis.client.set).not.toHaveBeenCalled();
  });

  it('replays the first response for a retry with the same key, without running the handler again', async () => {
    const { interceptor, context, status } = setup(HttpStatus.CREATED);
    const first = handler({ id: 'log-1' });
    const retry = handler({ id: 'log-2' });
    const ctx = context({ 'idempotency-key': 'meal-abc12345' });

    await expect(run(interceptor, ctx, first)).resolves.toEqual({ id: 'log-1' });
    await expect(run(interceptor, ctx, retry)).resolves.toEqual({ id: 'log-1' });
    expect(retry.handle).not.toHaveBeenCalled();
    expect(status).toHaveBeenCalledWith(HttpStatus.CREATED);
  });

  it("keeps one user's key away from another user's request", async () => {
    const { interceptor, context } = setup();
    await run(interceptor, context({ 'idempotency-key': 'same-key-123' }, 'user-1'), handler({ id: 'a' }));
    const other = handler({ id: 'b' });
    await expect(run(interceptor, context({ 'idempotency-key': 'same-key-123' }, 'user-2'), other)).resolves.toEqual({ id: 'b' });
    expect(other.handle).toHaveBeenCalled();
  });

  it('answers 409 IDEMPOTENCY_REQUEST_IN_PROGRESS while the first request is still running', async () => {
    const { interceptor, context, redis } = setup();
    redis.store.set('idem:user-1:POST:/api/v1/gyms/g1/members/m1/food-logs:slow-key-1', JSON.stringify({ state: 'in_progress' }));
    await expect(run(interceptor, context({ 'idempotency-key': 'slow-key-1' }), handler({}))).rejects.toMatchObject({
      statusCode: 409,
      code: 'IDEMPOTENCY_REQUEST_IN_PROGRESS',
    });
  });

  it('frees the key when the request fails, so a retry runs again', async () => {
    const { interceptor, context } = setup();
    const ctx = context({ 'idempotency-key': 'fail-then-ok' });
    const failing: CallHandler = { handle: () => throwError(() => new Error('provider timeout')) };
    await expect(run(interceptor, ctx, failing)).rejects.toThrow('provider timeout');
    const retry = handler({ id: 'log-1' });
    await expect(run(interceptor, ctx, retry)).resolves.toEqual({ id: 'log-1' });
    expect(retry.handle).toHaveBeenCalled();
  });

  it('refuses a malformed key with 422 IDEMPOTENCY_KEY_INVALID', () => {
    const { interceptor, context } = setup();
    expect(() => interceptor.intercept(context({ 'idempotency-key': 'short' }), handler({}))).toThrow(
      expect.objectContaining({ code: 'IDEMPOTENCY_KEY_INVALID', statusCode: 422 }),
    );
  });

  it('runs the request normally when Redis is down', async () => {
    const { interceptor, context, redis } = setup();
    redis.client.set.mockRejectedValueOnce(new Error('ECONNREFUSED'));
    const next = handler({ id: 'log-1' });
    await expect(run(interceptor, context({ 'idempotency-key': 'redis-down-1' }), next)).resolves.toEqual({ id: 'log-1' });
    expect(next.handle).toHaveBeenCalled();
  });
});
