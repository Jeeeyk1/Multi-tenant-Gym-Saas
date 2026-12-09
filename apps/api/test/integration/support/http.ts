import type { INestApplication } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import request from 'supertest';
import { PASSWORD } from './world';

export const PREFIX = '/api/v1';

// Random start per test file (each file has its own module registry), then counted up.
let ipCounter = randomInt(1, 2 ** 24 - 100_000);

/**
 * A client address no other request in this run uses. The app trusts one proxy hop (configureApp), so
 * X-Forwarded-For decides the IP the per-IP auth throttle counts. Unique addresses keep sign-ins in one
 * test from using up another test's allowance.
 */
export function uniqueIp(): string {
  ipCounter += 1;
  return `10.${(ipCounter >> 16) & 255}.${(ipCounter >> 8) & 255}.${ipCounter & 255}`;
}

export interface Session {
  accessToken: string;
  refreshToken: string;
}

/** `ip` pins the client address (for rate limit tests); by default every request gets a new one. */
export function api(app: INestApplication, options: { ip?: string } = {}) {
  const server = app.getHttpServer();
  const withAuth = (req: request.Test, token?: string): request.Test => {
    req.set('X-Forwarded-For', options.ip ?? uniqueIp());
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };
  return {
    get: (path: string, token?: string) => withAuth(request(server).get(PREFIX + path), token),
    post: (path: string, body?: object, token?: string) =>
      withAuth(request(server).post(PREFIX + path), token).send(body ?? {}),
    patch: (path: string, body?: object, token?: string) =>
      withAuth(request(server).patch(PREFIX + path), token).send(body ?? {}),
    put: (path: string, body?: object, token?: string) =>
      withAuth(request(server).put(PREFIX + path), token).send(body ?? {}),
    delete: (path: string, token?: string) => withAuth(request(server).delete(PREFIX + path), token),
    /** Any method, for the route sweep. */
    call: (method: string, path: string, token: string | undefined, body?: object) => {
      const verb = method.toLowerCase() as 'get' | 'post' | 'patch' | 'put' | 'delete';
      const req = withAuth(request(server)[verb](path), token);
      return verb === 'get' || verb === 'delete' ? req : req.send(body ?? {});
    },
  };
}

export async function gymLogin(
  app: INestApplication,
  gymCode: string,
  email: string,
  password = PASSWORD,
): Promise<Session> {
  const res = await api(app).post('/auth/gym/login', { gymCode, email, password });
  if (res.status !== 200) throw new Error(`gym login for ${email} failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { accessToken: res.body.accessToken, refreshToken: res.body.refreshToken };
}

export async function orgLogin(app: INestApplication, orgSlug: string, email: string): Promise<Session> {
  const res = await api(app).post('/auth/org/login', { orgSlug, email, password: PASSWORD });
  if (res.status !== 200) throw new Error(`org login for ${email} failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { accessToken: res.body.accessToken, refreshToken: res.body.refreshToken };
}
