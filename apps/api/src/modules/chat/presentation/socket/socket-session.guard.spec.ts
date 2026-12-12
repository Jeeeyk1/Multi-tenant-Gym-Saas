import type { ExecutionContext } from '@nestjs/common';
import { WsException } from '@nestjs/websockets';
import { SocketSessionGuard } from './socket-session.guard';

const contextFor = (data: Record<string, unknown>) =>
  ({ switchToWs: () => ({ getClient: () => ({ data }) }) }) as unknown as ExecutionContext;

describe('SocketSessionGuard', () => {
  const guard = new SocketSessionGuard();
  const user = { sub: 'u-1' };

  it('lets events through while the token is valid', async () => {
    await expect(guard.canActivate(contextFor({ user, expiresAt: Date.now() + 60_000 }))).resolves.toBe(true);
  });

  it('answers TOKEN_EXPIRED after the token expired', async () => {
    const result = guard.canActivate(contextFor({ user, expiresAt: Date.now() - 1 }));
    await expect(result).rejects.toBeInstanceOf(WsException);
    await expect(result).rejects.toMatchObject({ error: { error: 'TOKEN_EXPIRED' } });
  });

  it('refuses a socket that never authenticated', async () => {
    await expect(guard.canActivate(contextFor({}))).rejects.toBeInstanceOf(WsException);
  });

  it('waits for the connection to finish authenticating before deciding (BUG-0134)', async () => {
    // `join` arrives while handleConnection is still checking gym access: the user is set when it finishes.
    const data: Record<string, unknown> = {};
    data.ready = new Promise<void>((resolve) =>
      setTimeout(() => {
        data.user = user;
        data.expiresAt = Date.now() + 60_000;
        resolve();
      }, 10),
    );
    await expect(guard.canActivate(contextFor(data))).resolves.toBe(true);
  });

  it('refuses after waiting when authentication failed', async () => {
    const data: Record<string, unknown> = { ready: Promise.resolve() };
    await expect(guard.canActivate(contextFor(data))).rejects.toBeInstanceOf(WsException);
  });
});
