import { Logger, UseFilters, UseGuards, UsePipes } from '@nestjs/common';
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
import {
  ChatSessionsService,
  conversationRoom,
  gymRoom,
  gymUserRoom,
  userRoom,
} from './application/chat-sessions.service';
import { SocketSessionGuard, TOKEN_EXPIRED } from './presentation/socket/socket-session.guard';
import { openConversation } from './application/conversation-access';
import {
  ConversationEventDto,
  DeleteMessageEventDto,
  ReactToMessageEventDto,
  SendMessageEventDto,
} from './presentation/dto/chat-socket-events.dto';
import { JsonPayloadPipe } from './presentation/socket/json-payload.pipe';
import { socketValidationPipe } from './presentation/socket/socket-validation.pipe';
import { SocketAckExceptionFilter } from './presentation/socket/socket-ack-exception.filter';
import { SubscriptionStatusGuard } from '../billing/application/subscription-status.guard';
import { RequireActiveMembership } from '../members/application/require-active-membership.decorator';
import { Permission } from '../../common/enums';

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
 *   JWT must be passed in the socket.io handshake auth payload (never the URL, where proxies log it):
 *     socket = io('/chat', { auth: { token: '<jwt>' } })
 *   The token is validated in handleConnection; invalid connections are
 *   rejected immediately.
 *
 * Payloads are validated with the REST DTOs (presentation/dto/chat-socket-events.dto.ts), so the same
 * limits apply (e.g. 4000 characters per message). Global guards don't run for socket events, so the
 * subscription lock is applied here: a gym whose subscription is locked gets SUBSCRIPTION_INACTIVE.
 * Sending, reacting and deleting are member writes (@RequireActiveMembership, as on the REST routes): an expired
 * membership gets MEMBERSHIP_NOT_ACTIVE. `join` (receiving a conversation live) and `conversation.read` stay open,
 * because an expired membership still reads its chat history.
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
 * Session:
 *   At connect the person must still have active staff access or a membership that signs in at the
 *   token's gym. The socket lives only as long as its access token: at expiry the server emits
 *   `error` { code: 'TOKEN_EXPIRED' } and disconnects, and an event sent after expiry is answered
 *   { error: 'TOKEN_EXPIRED' }. The client reconnects with a fresh token. Sockets are also closed on
 *   sign-out, when sessions are revoked, on staff role or role-setting changes, and when the gym is
 *   suspended.
 *
 * All client→server events return an acknowledgement:
 *   success → { ok: true, ...data }
 *   failure → { error: '<ERROR_CODE>', message: '<human text>' }   (VALIDATION_FAILED for a bad payload)
 */
// CORS for the socket is set centrally in RedisIoAdapter.createIOServer (from app.corsOrigins).
@WebSocketGateway({ namespace: '/chat' })
@UseGuards(SocketSessionGuard, SubscriptionStatusGuard)
@UsePipes(new JsonPayloadPipe(), socketValidationPipe())
@UseFilters(new SocketAckExceptionFilter())
export class ChatGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  private readonly server!: Server;

  private readonly logger = new Logger(ChatGateway.name);
  /** Closes each socket when its access token expires. */
  private readonly expiryTimers = new Map<string, NodeJS.Timeout>();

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
    // The client emits `join` as soon as it connects, before the access check below has finished. The session guard
    // waits for this promise, so those first events aren't refused for a user that isn't set yet.
    const ready = this.authenticate(socket);
    socket.data.ready = ready;
    await ready;
  }

  private async authenticate(socket: Socket): Promise<void> {
    try {
      const raw: unknown = socket.handshake.auth?.token;
      const token = typeof raw === 'string' ? raw.replace(/^Bearer\s+/i, '').trim() : undefined;
      if (!token) throw new Error('No token provided');

      const user = this.tokens.verifyUser(token);
      if (user.type !== 'gym') throw new Error('Org tokens cannot access chat');
      const exp = (user as { exp?: number }).exp;
      if (typeof exp !== 'number') throw new Error('Token has no expiry');

      // The token can outlive a suspension or removal by up to 15 minutes: check access now.
      if (!(await this.repo.hasGymAccess(user))) throw new Error('No access to this gym');

      socket.data.user = user;
      socket.data.expiresAt = exp * 1000;
      this.scheduleExpiry(socket, exp * 1000);
      await socket.join([gymUserRoom(user.gymId, user.sub), gymRoom(user.gymId), userRoom(user.sub)]);
      // A removal that committed while this socket was connecting closed the person's sockets before this one was in
      // its rooms, so it was missed: check again now that it would receive room messages.
      if (!(await this.repo.hasGymAccess(user))) throw new Error('No access to this gym');
      this.logger.debug(`Connected: socket=${socket.id} user=${user.sub} gym=${user.gymId}`);
    } catch (err: any) {
      // An event waiting on `ready` must not pass the session guard on a socket that failed here (for example the
      // room join failing after the user was set).
      socket.data.user = undefined;
      socket.data.expiresAt = undefined;
      // Emit the error so the client can read it before the socket closes
      socket.emit('error', {
        code: 'UNAUTHORIZED',
        message: err.message ?? 'Authentication failed',
      });
      socket.disconnect();
    }
  }

  handleDisconnect(socket: Socket) {
    const timer = this.expiryTimers.get(socket.id);
    if (timer) clearTimeout(timer);
    this.expiryTimers.delete(socket.id);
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
    @MessageBody() { conversationId }: ConversationEventDto,
  ) {
    const user: GymAuthUser = socket.data.user;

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
  @RequireActiveMembership()
  async handleSendMessage(
    @ConnectedSocket() socket: Socket,
    @MessageBody() { conversationId, content, replyToId }: SendMessageEventDto,
  ) {
    const user: GymAuthUser = socket.data.user;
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
   * Soft-delete a message; the use case broadcasts 'message.deleted' to the room.
   * Clients should replace the message content with "This message was deleted".
   */
  @SubscribeMessage('message.delete')
  @RequireActiveMembership({ staffPermission: Permission.CHAT_MANAGE })
  async handleDeleteMessage(
    @ConnectedSocket() socket: Socket,
    @MessageBody() { conversationId, messageId }: DeleteMessageEventDto,
  ) {
    const user: GymAuthUser = socket.data.user;
    try {
      // The use case broadcasts 'message.deleted', for REST deletes too.
      await this.deleteMessageUseCase.execute(
        user.gymId,
        conversationId,
        messageId,
        user,
      );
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
  @RequireActiveMembership()
  async handleReaction(
    @ConnectedSocket() socket: Socket,
    @MessageBody() { conversationId, messageId, emoji }: ReactToMessageEventDto,
  ) {
    const user: GymAuthUser = socket.data.user;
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
    @MessageBody() { conversationId }: ConversationEventDto,
  ) {
    const user: GymAuthUser = socket.data.user;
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

  /** Tells the client its session expired, then closes the socket. */
  private scheduleExpiry(socket: Socket, expiresAt: number): void {
    // setTimeout holds at most ~24.8 days; access tokens last minutes, so the cap never bites in practice.
    const delay = Math.min(Math.max(expiresAt - Date.now(), 0), 2 ** 31 - 1);
    const timer = setTimeout(() => {
      this.expiryTimers.delete(socket.id);
      socket.emit('error', { code: TOKEN_EXPIRED, message: 'Session expired. Reconnect with a new token.' });
      socket.disconnect(true);
    }, delay);
    timer.unref?.();
    this.expiryTimers.set(socket.id, timer);
  }

  private room(conversationId: string): string {
    return conversationRoom(conversationId);
  }
}
