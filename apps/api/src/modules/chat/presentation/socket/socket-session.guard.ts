import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { WsException } from '@nestjs/websockets';
import type { Socket } from 'socket.io';

export const TOKEN_EXPIRED = 'TOKEN_EXPIRED';

/** When the socket's access token expires (ms since epoch); stored at connect. */
export function socketExpiresAt(socket: Socket): number | undefined {
  return typeof socket.data?.expiresAt === 'number' ? socket.data.expiresAt : undefined;
}

/**
 * A socket is authenticated once, when it connects, so it must not outlive the token it connected
 * with. Events sent after the token's expiry are refused with `{ error: 'TOKEN_EXPIRED' }`; the
 * client reconnects with a fresh token. (The gateway also closes the socket at expiry.)
 */
@Injectable()
export class SocketSessionGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const socket = context.switchToWs().getClient<Socket>();
    // Events can arrive while the connection is still being authenticated (the gateway sets this promise).
    if (socket.data?.ready instanceof Promise) await socket.data.ready;
    const expiresAt = socketExpiresAt(socket);
    if (!socket.data?.user || expiresAt === undefined || Date.now() >= expiresAt) {
      throw new WsException({ error: TOKEN_EXPIRED, message: 'Session expired. Reconnect with a new token.' });
    }
    return true;
  }
}
