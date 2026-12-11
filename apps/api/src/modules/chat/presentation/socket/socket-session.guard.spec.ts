import type { ExecutionContext } from '@nestjs/common';
import { WsException } from '@nestjs/websockets';
import { SocketSessionGuard } from './socket-session.guard';

const contextFor = (data: object) =>
  ({ switchToWs: () => ({ getClient: () => ({ data }) }) }) as unknown as ExecutionContext;

describe('SocketSessionGuard', () => {
  const guard = new SocketSessionGuard();
  const user = { sub: 'u-1' };

  it('lets events through while the token is valid', () => {
    expect(guard.canActivate(contextFor({ user, expiresAt: Date.now() + 60_000 }))).toBe(true);
  });

  it('answers TOKEN_EXPIRED after the token expired', () => {
    try {
      guard.canActivate(contextFor({ user, expiresAt: Date.now() - 1 }));
      fail('expected an exception');
    } catch (err) {
      expect(err).toBeInstanceOf(WsException);
      expect((err as WsException).getError()).toMatchObject({ error: 'TOKEN_EXPIRED' });
    }
  });

  it('refuses a socket that never authenticated', () => {
    expect(() => guard.canActivate(contextFor({}))).toThrow(WsException);
  });
});
