import { io, type Socket } from 'socket.io-client';
import { getChatSocketToken } from './actions/chat-session';

/** Error codes the chat server uses when the socket's access token is missing, invalid or expired. */
const SESSION_ERROR_CODES = new Set(['TOKEN_EXPIRED', 'UNAUTHORIZED']);

const FIRST_DELAY_MS = 500;
const MAX_DELAY_MS = 30_000;
/** Reconnects in a row before giving up. */
const MAX_ATTEMPTS = 6;
/** A connection that stays up this long resets the attempt count. */
const STABLE_AFTER_MS = 10_000;

export function isSessionError(code: string | undefined): boolean {
  return code !== undefined && SESSION_ERROR_CODES.has(code);
}

export interface ChatConnection {
  socket: Socket;
  /**
   * Call with an ack's error code. When the server refused the event because the token expired, reconnects
   * with a fresh token and returns true; the caller should let the person try again.
   */
  handleAckError(code: string | undefined): boolean;
  /** Disconnects for good (component unmount). */
  close(): void;
}

interface Options {
  url: string;
  /** The refresh token was refused: the session is over. */
  onSignedOut(): void;
  /** Reconnecting kept failing; the socket stays closed. */
  onGiveUp(): void;
}

/**
 * Chat socket that survives access-token expiry. The token is fetched from the server for every connection
 * attempt (it is never part of the page), and when the server closes the socket (expired token, or any other
 * server-side disconnect) it reconnects with backoff, up to MAX_ATTEMPTS in a row.
 */
export function connectChatSocket({ url, onSignedOut, onGiveUp }: Options): ChatConnection {
  let closed = false;
  let attempts = 0;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let stableTimer: ReturnType<typeof setTimeout> | undefined;

  const end = (notify: () => void) => {
    if (closed) return;
    closed = true;
    clearTimeout(retryTimer);
    clearTimeout(stableTimer);
    socket.disconnect();
    notify();
  };

  const socket = io(url, {
    transports: ['websocket'],
    // Called before every connection attempt, so reconnects always use the current token.
    auth: (cb) => {
      getChatSocketToken().then(
        (result) => {
          if (result.status === 'signed-out') {
            end(onSignedOut);
            return;
          }
          // 'unavailable': connect without a token; the server refuses and the reconnect tries again.
          cb({ token: result.status === 'ok' ? result.token : '' });
        },
        // The action couldn't be reached: connect without a token; the server refuses and we retry.
        () => cb({ token: '' }),
      );
    },
  });

  const scheduleReconnect = () => {
    if (closed || retryTimer) return;
    if (attempts >= MAX_ATTEMPTS) {
      end(onGiveUp);
      return;
    }
    const delay = Math.min(MAX_DELAY_MS, FIRST_DELAY_MS * 2 ** attempts);
    attempts += 1;
    retryTimer = setTimeout(() => {
      retryTimer = undefined;
      if (!closed) socket.connect();
    }, delay);
  };

  socket.on('connect', () => {
    clearTimeout(stableTimer);
    stableTimer = setTimeout(() => {
      attempts = 0;
    }, STABLE_AFTER_MS);
  });

  socket.on('disconnect', (reason) => {
    clearTimeout(stableTimer);
    // Socket.IO reconnects by itself after network drops, but never after the server closed the socket.
    if (reason === 'io server disconnect') scheduleReconnect();
  });

  return {
    socket,
    handleAckError(code) {
      if (code !== 'TOKEN_EXPIRED' || closed) return false;
      // The server closes the socket too; disconnecting here makes sure the reconnect happens once.
      socket.disconnect();
      scheduleReconnect();
      return true;
    },
    close() {
      closed = true;
      clearTimeout(retryTimer);
      clearTimeout(stableTimer);
      socket.disconnect();
    },
  };
}
