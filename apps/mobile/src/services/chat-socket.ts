import { io, type Socket } from 'socket.io-client';
import { API_ORIGIN } from '../constants/env';
import { endExpiredSession, getAccessToken, reportMembershipNotActive, silentRefresh } from './api';
import { AuthSessionErrorCode, MembershipAccessErrorCode } from '../constants/enums';

const TOKEN_EXPIRED = 'TOKEN_EXPIRED';

/** Error codes the chat server uses when the socket's access token is missing, invalid, expired or its session ended. */
const SESSION_ERROR_CODES = new Set<string>([TOKEN_EXPIRED, 'UNAUTHORIZED', AuthSessionErrorCode.SESSION_ENDED]);

const FIRST_DELAY_MS = 500;
const MAX_DELAY_MS = 30_000;
/** Reconnects in a row before giving up. */
const MAX_ATTEMPTS = 6;
/** A connection that stays up this long resets the attempt count. */
const STABLE_AFTER_MS = 10_000;

export function isSessionError(code: string | undefined): boolean {
  return code !== undefined && SESSION_ERROR_CODES.has(code);
}

/** The ack said the session ended; handleAckError signs the person out, so there's nothing to tell them in chat. */
export function isSessionEnded(code: string | undefined): boolean {
  return code === AuthSessionErrorCode.SESSION_ENDED;
}

export interface ChatConnection {
  socket: Socket;
  /**
   * Call with an ack's error code. When the server refused the event because the token expired, refreshes the
   * token, reconnects and returns true; the caller should let the person try again. When the session ended
   * (suspended or removed), closes the socket, signs the person out and returns true. MEMBERSHIP_NOT_ACTIVE is
   * reported like an API refusal (see reportMembershipNotActive) and returns false: the caller still says so.
   */
  handleAckError(code: string | undefined): boolean;
  /** Disconnects for good (screen unmount). */
  close(): void;
}

interface Options {
  /** Reconnecting kept failing; the socket stays closed. */
  onGiveUp?(): void;
}

/**
 * Chat socket that survives access-token expiry. Every connection attempt reads the current token from
 * SecureStore. When the server closes the socket it reconnects with backoff, up to MAX_ATTEMPTS in a row,
 * refreshing the token first when the server said it was expired or refused. A refused refresh token ends the
 * session the same way an API call does (AuthContext signs the person out).
 */
export function connectChatSocket({ onGiveUp }: Options = {}): ChatConnection {
  let closed = false;
  let attempts = 0;
  let needsRefresh = false;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let stableTimer: ReturnType<typeof setTimeout> | undefined;

  const socket = io(`${API_ORIGIN}/chat`, {
    transports: ['websocket'],
    // Called before every connection attempt, so reconnects always use the current token.
    auth: (cb) => {
      getAccessToken().then(
        (token) => cb({ token: token ?? '' }),
        () => cb({ token: '' }),
      );
    },
  });

  const stop = () => {
    closed = true;
    clearTimeout(retryTimer);
    clearTimeout(stableTimer);
    socket.disconnect();
  };

  // Suspended or removed: the refresh would be refused too, so sign out now, like an API call's SESSION_ENDED.
  const endSession = () => {
    stop();
    void endExpiredSession();
  };

  const reconnect = async () => {
    if (needsRefresh) {
      try {
        if (!(await silentRefresh())) {
          stop();
          await endExpiredSession();
          return;
        }
        needsRefresh = false;
      } catch {
        // Offline or the API failed: keep the session and try again later.
        scheduleReconnect();
        return;
      }
    }
    if (!closed) socket.connect();
  };

  function scheduleReconnect() {
    if (closed || retryTimer) return;
    if (attempts >= MAX_ATTEMPTS) {
      stop();
      onGiveUp?.();
      return;
    }
    const delay = Math.min(MAX_DELAY_MS, FIRST_DELAY_MS * 2 ** attempts);
    attempts += 1;
    retryTimer = setTimeout(() => {
      retryTimer = undefined;
      if (!closed) void reconnect();
    }, delay);
  }

  // Emitted by the server just before it closes a socket it won't serve (bad or expired token, among others).
  socket.on('error', (payload: { code?: string } | undefined) => {
    if (isSessionEnded(payload?.code)) endSession();
    else if (isSessionError(payload?.code)) needsRefresh = true;
  });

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
      if (closed) return false;
      if (code === MembershipAccessErrorCode.MEMBERSHIP_NOT_ACTIVE) reportMembershipNotActive();
      if (isSessionEnded(code)) {
        endSession();
        return true;
      }
      if (code !== TOKEN_EXPIRED) return false;
      needsRefresh = true;
      // The server closes the socket too; disconnecting here makes sure the reconnect happens once.
      socket.disconnect();
      scheduleReconnect();
      return true;
    },
    close: stop,
  };
}
