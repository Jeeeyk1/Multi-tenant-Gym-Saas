import type { ExecutionContext } from '@nestjs/common';
import { WsException } from '@nestjs/websockets';
import { SocketSessionGuard } from './socket-session.guard';

const disconnect = jest.fn();
const contextFor = (data: Record<string, unknown>) =>
  ({ switchToWs: () => ({ getClient: () => ({ data, disconnect }) }) }) as unknown as ExecutionContext;

describe('SocketSessionGuard', () => {
  const findUnique = jest.fn();
  const guard = new SocketSessionGuard({ gymMember: { findUnique } } as never);
  const user = { sub: 'u-1' };
  const memberOnly = { sub: 'u-2', type: 'gym', gymId: 'g-1', roles: ['MEMBER'], permissions: [] };

  beforeEach(() => {
    findUnique.mockReset();
    disconnect.mockReset();
  });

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

  it('lets a member-only socket through while the membership still signs in', async () => {
    findUnique.mockResolvedValue({ status: 'EXPIRED' });
    await expect(guard.canActivate(contextFor({ user: memberOnly, expiresAt: Date.now() + 60_000 }))).resolves.toBe(true);
    expect(findUnique).toHaveBeenCalledWith({
      where: { gymId_userId: { gymId: 'g-1', userId: 'u-2' } },
      select: { status: true },
    });
  });

  it.each([
    ['removed', null],
    ['suspended', { status: 'SUSPENDED' }],
    ['deleted', { status: 'DELETED' }],
  ])('refuses and closes a member-only socket whose membership was %s', async (_label, row) => {
    findUnique.mockResolvedValue(row);
    const result = guard.canActivate(contextFor({ user: memberOnly, expiresAt: Date.now() + 60_000 }));
    await expect(result).rejects.toMatchObject({ error: { error: 'SESSION_ENDED' } });
    await new Promise((resolve) => setImmediate(resolve));
    expect(disconnect).toHaveBeenCalledWith(true);
  });

  it('does not look up a membership for a staff socket, also when they are a member', async () => {
    const staff = { ...memberOnly, roles: ['STAFF', 'MEMBER'] };
    await expect(guard.canActivate(contextFor({ user: staff, expiresAt: Date.now() + 60_000 }))).resolves.toBe(true);
    expect(findUnique).not.toHaveBeenCalled();
  });
});
