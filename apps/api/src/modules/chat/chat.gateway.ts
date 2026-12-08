import { Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { AccessTokenService } from '../../common/auth/access-token.service';
import { Server, Socket } from 'socket.io';
import { ChatRepository } from './infrastructure/persistence/chat.repository';
import { ChatSafetyRepository } from './infrastructure/persistence/chat-safety.repository';
import { SendMessageUseCase } from './application/use-cases/send-message.use-case';
import { DeleteMessageUseCase } from './application/use-cases/delete-message.use-case';
import { ReactToMessageUseCase } from './application/use-cases/react-to-message.use-case';
import { MarkConversationReadUseCase } from './application/use-cases/mark-conversation-read.use-case';
import type { GymAuthUser } from '../../common/types/auth.types';
import { ChatSessionsService, conversationRoom, gymUserRoom } from './application/chat-sessions.service';
import { openConversation } from './application/conversation-access';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ─── Payload shapes ───────────────────────────────────────────────────────────

interface JoinPayload {
  conversationId: string;
}

interface SendPayload {
  conversationId: string;
  content: string;
  replyToId?: string;
}

interface DeletePayload {
  conversationId: string;
  messageId: string;
}

interface ReactPayload {
  conversationId: string;
  messageId: string;
  emoji: string;
}

interface ReadPayload {
  conversationId: string;
}

// ─── Gateway ──────────────────────────────────────────────────────────────────

/**
 * Real-time chat gateway.
 *
 * Namespace: /chat
 *   Isolated from REST traffic. Future namespaces (e.g. /notifications) can
 *   be added independently.
 *
 * Room naming: 'conversation:{conversationId}'
 *   Works identically for COMMUNITY, DIRECT, and GROUP conversation types.
 *   Adding private/group chat later requires no changes here — just create the
 *   conversation record and enrol the users; the gateway handles the rest.
 *
 * Auth:
 *   JWT must be passed in the socket.io handshake:
 *     socket = io('/chat', { auth: { token: '<jwt>' } })
 *   The token is validated in handleConnection; invalid connections are
 *   rejected immediately.
 *
 * Events (client → server):
 *   join               { conversationId }                  → join a room
 *   message.send       { conversationId, content, replyToId? }
 *   message.delete     { conversationId, messageId }
 *   message.react      { conversationId, messageId, emoji }
 *   conversation.read  { conversationId }
 *
 * Events (server → room):
 *   message.new        { ...messageShape }
 *   message.deleted    { messageId, conversationId }
 *   message.reaction   { messageId, conversationId, userId, action, emoji }
 *
 * Events (server → one person, from REST):
 *   channel.request    { conversationId, status }           → their join request was approved or declined
 *
 * All client→server events return an acknowledgement:
 *   success → { ok: true, ...data }
 *   failure → { error: '<ERROR_CODE>', message: '<human text>' }
 */
// CORS for the socket is set centrally in RedisIoAdapter.createIOServer (from app.corsOrigins).
@WebSocketGateway({ namespace: '/chat' })
export class ChatGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  private readonly server!: Server;

  private readonly logger = new Logger(ChatGateway.name);

  constructor(
    private readonly tokens: AccessTokenService,
    private readonly repo: ChatRepository,
    private readonly sendMessageUseCase: SendMessageUseCase,
    private readonly deleteMessageUseCase: DeleteMessageUseCase,
    private readonly reactToMessageUseCase: ReactToMessageUseCase,
    private readonly markConversationReadUseCase: MarkConversationReadUseCase,
    private readonly sessions: ChatSessionsService,
    private readonly safety: ChatSafetyRepository,
  ) {}

  afterInit(server: Server) {
    this.sessions.attach(server);
  }

  // ─── Connection lifecycle ─────────────────────────────────────────────────

  async handleConnection(socket: Socket) {
    try {
      const raw: string | undefined =
        socket.handshake.auth?.token ??
        (socket.handshake.query?.token as string | undefined) ??
        socket.handshake.headers?.authorization;

      const token = raw?.replace(/^Bearer\s+/i, '').trim();
      if (!token) throw new Error('No token provided');

      const user = this.tokens.verifyUser(token);
      if (user.type !== 'gym') throw new Error('Org tokens cannot access chat');

      socket.data.user = user;
      await socket.join(gymUserRoom(user.gymId, user.sub));
      this.logger.debug(`Connected: socket=${socket.id} user=${user.sub} gym=${user.gymId}`);
    } catch (err: any) {
      // Emit the error so the client can read it before the socket closes
      socket.emit('error', {
        code: 'UNAUTHORIZED',
        message: err.message ?? 'Authentication failed',
      });
      socket.disconnect();
    }
  }

  handleDisconnect(socket: Socket) {
    const user: GymAuthUser | undefined = socket.data.user;
    this.logger.debug(`Disconnected: socket=${socket.id} user=${user?.sub ?? 'unknown'}`);
  }

  // ─── join ─────────────────────────────────────────────────────────────────

  /**
   * Subscribe to a conversation room. Must be called for each conversation
   * the client wants to receive real-time events from.
   *
   * The gateway re-validates conversation membership on every join so that
   * a revoked membership takes effect without requiring a reconnect.
   */
  @SubscribeMessage('join')
  async handleJoin(
    @ConnectedSocket() socket: Socket,
    @MessageBody() payload: JoinPayload,
  ) {
    const user: GymAuthUser = socket.data.user;
    const { conversationId } = this.parse<JoinPayload>(payload);
    if (typeof conversationId !== 'string' || !UUID.test(conversationId)) return { error: 'CONVERSATION_NOT_FOUND' };

    // Same check as the REST routes: General is open to everyone, other channels need membership (joining or an
    // approved request), so a socket `join` can't get anyone into a channel that needs approval.
    try {
      await openConversation(this.repo, user.gymId, conversationId, user);
    } catch (err) {
      const { code, message } = err as { code?: string; message?: string };
      return { error: code ?? 'JOIN_FAILED', message };
    }

    await socket.join(this.room(conversationId));
    this.logger.debug(`User ${user.sub} joined ${this.room(conversationId)}`);
    return { ok: true };
  }

  // ─── message.send ─────────────────────────────────────────────────────────

  /**
   * Persist a message and broadcast 'message.new' to all room members
   * (including the sender — simplifies client-side state management).
   */
  @SubscribeMessage('message.send')
  async handleSendMessage(
    @ConnectedSocket() socket: Socket,
    @MessageBody() payload: SendPayload,
  ) {
    const user: GymAuthUser = socket.data.user;
    const { conversationId, content, replyToId } = this.parse<SendPayload>(payload);
    try {
      const message = await this.sendMessageUseCase.execute(
        user.gymId,
        conversationId,
        { content, replyToId },
        user,
      );
      // People who blocked the sender don't get it live either (their history leaves it out too).
      const blockers = await this.blockersOf(user.sub);
      this.server
        .to(this.room(conversationId))
        .except(blockers.map((blockerId) => gymUserRoom(user.gymId, blockerId)))
        .emit('message.new', message);
      return { ok: true, message };
    } catch (err: any) {
      return { error: err.code ?? 'SEND_FAILED', message: err.message };
    }
  }

  // ─── message.delete ───────────────────────────────────────────────────────

  /**
   * Soft-delete a message and broadcast 'message.deleted' to the room.
   * Clients should replace the message content with "This message was deleted".
   */
  @SubscribeMessage('message.delete')
  async handleDeleteMessage(
    @ConnectedSocket() socket: Socket,
    @MessageBody() payload: DeletePayload,
  ) {
    const user: GymAuthUser = socket.data.user;
    const { conversationId, messageId } = this.parse<DeletePayload>(payload);
    try {
      await this.deleteMessageUseCase.execute(
        user.gymId,
        conversationId,
        messageId,
        user,
      );
      this.server
        .to(this.room(conversationId))
        .emit('message.deleted', { messageId, conversationId });
      return { ok: true };
    } catch (err: any) {
      return { error: err.code ?? 'DELETE_FAILED', message: err.message };
    }
  }

  // ─── message.react ────────────────────────────────────────────────────────

  /**
   * Toggle an emoji reaction and broadcast 'message.reaction' to the room.
   * Sending the same emoji twice removes the reaction (toggle semantics).
   */
  @SubscribeMessage('message.react')
  async handleReaction(
    @ConnectedSocket() socket: Socket,
    @MessageBody() payload: ReactPayload,
  ) {
    const user: GymAuthUser = socket.data.user;
    const { conversationId, messageId, emoji } = this.parse<ReactPayload>(payload);
    try {
      const result = await this.reactToMessageUseCase.execute(
        user.gymId,
        conversationId,
        messageId,
        emoji,
        user,
      );
      this.server
        .to(this.room(conversationId))
        .emit('message.reaction', {
          messageId,
          conversationId,
          userId: user.sub,
          ...result,
        });
      return { ok: true, ...result };
    } catch (err: any) {
      return { error: err.code ?? 'REACT_FAILED', message: err.message };
    }
  }

  // ─── conversation.read ────────────────────────────────────────────────────

  /**
   * Update last_read_at to now. No room broadcast — this is per-user state.
   * The client uses the returned lastReadAt to calculate local unread counts.
   */
  @SubscribeMessage('conversation.read')
  async handleMarkRead(
    @ConnectedSocket() socket: Socket,
    @MessageBody() payload: ReadPayload,
  ) {
    const user: GymAuthUser = socket.data.user;
    const { conversationId } = this.parse<ReadPayload>(payload);
    try {
      const result = await this.markConversationReadUseCase.execute(
        user.gymId,
        conversationId,
        user,
      );
      return { ok: true, ...result };
    } catch (err: any) {
      return { error: err.code ?? 'READ_FAILED', message: err.message };
    }
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────

  /** Canonical room name. Prefix makes it easy to add other room types later. */
  /**
   * The message is already saved, so a failed lookup must not turn into a "send failed" ack (the app
   * would resend and post it twice). It falls back to everyone, as before blocking existed.
   */
  private async blockersOf(userId: string): Promise<string[]> {
    try {
      return await this.safety.blockerIds(userId);
    } catch (err) {
      this.logger.warn(`blockers not loaded; sending to the whole room user=${userId}: ${err instanceof Error ? err.message : String(err)}`);
      return [];
    }
  }

  private room(conversationId: string): string {
    return conversationRoom(conversationId);
  }

  /**
   * Some Socket.IO test clients (e.g. Hoppscotch) send event data as a JSON
   * string rather than a parsed object. This helper normalises both forms so
   * the gateway works correctly regardless of the client.
   */
  private parse<T>(payload: T | string): T {
    if (typeof payload === 'string') {
      try {
        return JSON.parse(payload) as T;
      } catch {
        return {} as T;
      }
    }
    return payload;
  }
}
