import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { WsException } from '@nestjs/websockets';
import type { Socket } from 'socket.io';
import { PrismaService } from '../../../../common/prisma/prisma.service';
import { gymSessionEnded } from '../../../../common/auth/member-session';
import { SessionErrorCode } from '../../../../common/enums';
import type { GymAuthUser } from '../../../../common/types/auth.types';

export const TOKEN_EXPIRED = 'TOKEN_EXPIRED';

/** When the socket's access token expires (ms since epoch); stored at connect. */
export function socketExpiresAt(socket: Socket): number | undefined {
  return typeof socket.data?.expiresAt === 'number' ? socket.data.expiresAt : undefined;
}

/**
 * A socket is authenticated once, when it connects, so it must not outlive the token it connected
 * with. Events sent after the token's expiry are refused with `{ error: 'TOKEN_EXPIRED' }`; the
 * client reconnects with a fresh token. (The gateway also closes the socket at expiry.)
 *
 * A socket whose access is gone (`gymSessionEnded`: staff deactivated or left without a role, a
 * member-only token whose membership no longer signs in, a deactivated or deleted user) is refused
 * with `{ error: 'SESSION_ENDED' }` and closed, like the HTTP routes (GymAccessGuard). Those changes
 * already close the person's sockets; this covers a close that didn't reach every instance.
 */
@Injectable()
export class SocketSessionGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const socket = context.switchToWs().getClient<Socket>();
    // Events can arrive while the connection is still being authenticated (the gateway sets this promise).
    if (socket.data?.ready instanceof Promise) await socket.data.ready;
    const expiresAt = socketExpiresAt(socket);
    if (!socket.data?.user || expiresAt === undefined || Date.now() >= expiresAt) {
      throw new WsException({ error: TOKEN_EXPIRED, message: 'Session expired. Reconnect with a new token.' });
    }
    if (await gymSessionEnded(this.prisma, socket.data.user as GymAuthUser)) {
      // Closed after the refusal is acknowledged, so the client reads the code and stops receiving the rooms.
      setImmediate(() => socket.disconnect(true));
      throw new WsException({ error: SessionErrorCode.SESSION_ENDED, message: 'Your access to this gym has ended.' });
    }
    return true;
  }
}
