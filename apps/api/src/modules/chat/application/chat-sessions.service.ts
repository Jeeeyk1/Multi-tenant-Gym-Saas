import { Injectable, Logger } from '@nestjs/common';
import type { Server } from 'socket.io';

/** Each person's sockets for one gym join this room, so they can be found across API instances. */
export function gymUserRoom(gymId: string, userId: string): string {
  return `gym-user:${gymId}:${userId}`;
}

/** Every socket of one gym joins this room, so a suspended gym's sockets can all be ended. */
export function gymRoom(gymId: string): string {
  return `gym:${gymId}`;
}

/** Every socket of one person, whatever the gym, joins this room. */
export function userRoom(userId: string): string {
  return `user:${userId}`;
}

/** Sockets that opened a conversation join this room. */
export function conversationRoom(conversationId: string): string {
  return `conversation:${conversationId}`;
}

/**
 * Reaches open chat sockets from outside the gateway: ending a person's sockets (e.g. after they
 * delete their account, since a socket is only authenticated when it connects) and announcing
 * changes made over REST (e.g. a moderator removing a message). The gateway hands over its
 * server at start-up; with the Redis adapter, rooms reach every instance.
 */
@Injectable()
export class ChatSessionsService {
  private readonly logger = new Logger(ChatSessionsService.name);
  private server: Server | null = null;

  attach(server: Server): void {
    this.server = server;
  }

  async disconnectUser(gymId: string, userId: string): Promise<void> {
    if (!this.server) {
      this.logger.warn(`chat server not ready; sockets not ended gym=${gymId} user=${userId}`);
      return;
    }
    this.server.in(gymUserRoom(gymId, userId)).disconnectSockets(true);
    this.logger.log(`chat sockets ended gym=${gymId} user=${userId}`);
  }

  /** Ends every chat socket of one gym (e.g. the gym was suspended). */
  disconnectGym(gymId: string): void {
    if (!this.server) {
      this.logger.warn(`chat server not ready; sockets not ended gym=${gymId}`);
      return;
    }
    this.server.in(gymRoom(gymId)).disconnectSockets(true);
    this.logger.log(`chat sockets ended gym=${gymId}`);
  }

  /** Ends every chat socket of one person at every gym (e.g. all their sessions were revoked). */
  disconnectUserEverywhere(userId: string): void {
    if (!this.server) {
      this.logger.warn(`chat server not ready; sockets not ended user=${userId}`);
      return;
    }
    this.server.in(userRoom(userId)).disconnectSockets(true);
    this.logger.log(`chat sockets ended user=${userId} (all gyms)`);
  }

  /** Takes a person's open sockets out of a channel they left, so they stop getting its live messages. */
  removeFromChannel(gymId: string, userId: string, conversationId: string): void {
    if (!this.server) {
      this.logger.warn(`chat server not ready; sockets not removed from conversation=${conversationId} user=${userId}`);
      return;
    }
    this.server.in(gymUserRoom(gymId, userId)).socketsLeave(conversationRoom(conversationId));
  }

  /** Empties an archived channel's room. Moderators who open it again re-join it. */
  closeChannel(conversationId: string): void {
    if (!this.server) {
      this.logger.warn(`chat server not ready; room not closed conversation=${conversationId}`);
      return;
    }
    this.server.in(conversationRoom(conversationId)).socketsLeave(conversationRoom(conversationId));
  }

  /** Tells the person their join request was decided, so an open app refreshes its channel list. */
  announceJoinDecision(gymId: string, userId: string, payload: { conversationId: string; status: string }): void {
    if (!this.server) {
      this.logger.warn(`chat server not ready; join decision not announced conversation=${payload.conversationId}`);
      return;
    }
    this.server.to(gymUserRoom(gymId, userId)).emit('channel.request', payload);
  }

  /** Same event as a delete over the socket, so open chats hide the message. */
  announceMessageDeleted(conversationId: string, messageId: string): void {
    if (!this.server) {
      this.logger.warn(`chat server not ready; delete not announced message=${messageId}`);
      return;
    }
    this.server.to(conversationRoom(conversationId)).emit('message.deleted', { messageId, conversationId });
  }
}
