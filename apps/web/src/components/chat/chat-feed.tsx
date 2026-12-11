'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { deleteMessage } from '@/lib/actions/chat';
import { connectChatSocket, isSessionError, type ChatConnection } from '@/lib/chat-socket';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { useToast } from '@/components/ui/toast-provider';
import { BadgeStack } from '@/components/badges/badge-stack';
import type { ChatMessage, EquippedBadge } from '@/types/api';

const WS_URL = process.env.NEXT_PUBLIC_API_URL
  ? process.env.NEXT_PUBLIC_API_URL.replace('/api/v1', '').replace('/api', '')
  : 'http://127.0.0.1:9001';

function getInitials(name: string): string {
  const parts = name.trim().split(' ');
  if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  return parts[0].slice(0, 2).toUpperCase();
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return 'Today';
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

interface Props {
  gymId: string;
  conversationId: string;
  initialMessages: ChatMessage[];
  currentUserId: string;
  equippedBadges: Record<string, EquippedBadge[]>;
  /** Archived channels keep their history for staff, but nobody can post. */
  archived?: boolean;
}

export function ChatFeed({ gymId, conversationId, initialMessages, currentUserId, equippedBadges, archived = false }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([...initialMessages].reverse());
  const messagesRef = useRef(messages);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);
  const [connected, setConnected] = useState(false);
  /** Reconnecting failed repeatedly; the page needs a reload. */
  const [gaveUp, setGaveUp] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const toast = useToast();
  const confirm = useConfirm();
  const connectionRef = useRef<ChatConnection | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    const connection = connectChatSocket({
      url: `${WS_URL}/chat`,
      // Same as an expired session anywhere else in the portal: back to sign-in.
      onSignedOut: () => window.location.assign('/'),
      onGiveUp: () => setGaveUp(true),
    });
    const { socket } = connection;
    connectionRef.current = connection;

    // Staff are reading the open channel, so keep its unread count at zero.
    const markRead = () => {
      if (!archived) socket.emit('conversation.read', { conversationId });
    };

    socket.on('connect', () => {
      setConnected(true);
      setGaveUp(false);
      socket.emit('join', { conversationId });
      markRead();
    });

    socket.on('disconnect', () => setConnected(false));

    socket.on('message.new', (msg: ChatMessage) => {
      setMessages((prev) => [...prev, msg]);
      markRead();
    });

    socket.on('message.deleted', ({ messageId }: { messageId: string }) => {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId ? { ...m, isDeleted: true, content: '' } : m,
        ),
      );
    });

    // Session errors (expired token) are handled by the reconnect; others are shown under the input.
    socket.on('error', (payload: { code?: string; message?: string }) => {
      if (!isSessionError(payload?.code)) setSendError(payload?.message ?? 'Live chat error.');
    });

    return () => {
      connection.close();
      connectionRef.current = null;
    };
  }, [conversationId, archived]);

  const handleSend = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const content = input.trim();
      const connection = connectionRef.current;
      if (!content || sending || !connection?.socket.connected) return;

      setSendError(null);
      setSending(true);

      connection.socket.emit(
        'message.send',
        { conversationId, content },
        (ack: { ok?: boolean; error?: string; message?: string }) => {
          setSending(false);
          if (connection.handleAckError(ack?.error)) {
            setSendError('Reconnecting to live chat. Send again in a moment.');
          } else if (ack?.error) {
            setSendError(ack.message ?? 'Failed to send message.');
          } else {
            setInput('');
          }
        },
      );
    },
    [input, sending, conversationId],
  );

  async function handleDelete(msgId: string) {
    const ok = await confirm({
      title: 'Delete this message?',
      message: 'Everyone in the chat will see that it was deleted.',
      confirmLabel: 'Delete',
      variant: 'destructive',
    });
    if (!ok || messagesRef.current.find((m) => m.id === msgId)?.isDeleted) return;
    setDeletingId(msgId);
    try {
      const connection = connectionRef.current;
      const socket = connection?.socket;
      if (connection && socket?.connected) {
        // The result comes back in the ack.
        await new Promise<void>((resolve) => {
          socket
            .timeout(10_000)
            .emit('message.delete', { conversationId, messageId: msgId }, (err: Error | null, ack?: { error?: string; message?: string }) => {
              // No reply: it may still have been deleted.
              if (err) toast.warning('No response from the server. Refresh to check whether the message was deleted.');
              else if (connection.handleAckError(ack?.error)) toast.warning('Reconnecting to live chat. Try again in a moment.');
              else if (ack?.error) toast.error(ack.message ?? 'Failed to delete message.');
              else toast.success('Message deleted.');
              resolve();
            });
        });
      } else {
        const result = await deleteMessage(gymId, conversationId, msgId);
        if (result.error) {
          toast.error(result.error);
        } else {
          // Only the socket event updates the list.
          setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, isDeleted: true, content: '' } : m)));
          toast.success('Message deleted.');
        }
      }
    } catch {
      toast.error('Could not delete message. Check your connection and try again.');
    } finally {
      setDeletingId(null);
    }
  }

  // Group messages by date
  const grouped: { date: string; msgs: ChatMessage[] }[] = [];
  for (const msg of messages) {
    const label = formatDate(msg.sentAt);
    const last = grouped[grouped.length - 1];
    if (last?.date === label) {
      last.msgs.push(msg);
    } else {
      grouped.push({ date: label, msgs: [msg] });
    }
  }

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Connection status bar */}
      {!connected && (
        <div className="px-5 py-1.5 text-xs text-center bg-warning-bg text-warning border-b border-warning/20 shrink-0">
          {gaveUp ? 'Live chat disconnected. Refresh the page to reconnect.' : 'Connecting to live chat…'}
        </div>
      )}

      {/* Message feed */}
      <div className="flex-1 overflow-y-auto min-h-0 px-5 py-4 space-y-1">
        {messages.length === 0 && (
          <div className="py-16 text-center text-sm text-muted-foreground">
            No messages yet. Start the conversation!
          </div>
        )}

        {grouped.map((group) => (
          <div key={group.date}>
            {/* Date divider */}
            <div className="flex items-center gap-3 my-4">
              <div className="flex-1 h-px bg-border" />
              <p className="text-xs text-muted-foreground font-medium">{group.date}</p>
              <div className="flex-1 h-px bg-border" />
            </div>

            {group.msgs.map((msg) => {
              const isOwn = msg.senderId === currentUserId;
              return (
                <div key={msg.id} className={`flex gap-3 items-start group py-1 ${isOwn ? 'flex-row-reverse' : ''}`}>
                  {/* Avatar */}
                  {!isOwn && (
                    <div className="w-8 h-8 rounded-full bg-surface border border-border flex items-center justify-center shrink-0 mt-0.5">
                      <span className="text-xs font-semibold text-primary">{getInitials(msg.sender.fullName)}</span>
                    </div>
                  )}

                  <div className={`max-w-[70%] ${isOwn ? 'items-end' : 'items-start'} flex flex-col gap-0.5`}>
                    {/* Sender name */}
                    <div className="flex items-center gap-1.5 px-1">
                      {!isOwn && <p className="text-xs text-muted-foreground font-medium">{msg.sender.fullName}</p>}
                      <BadgeStack badges={equippedBadges[msg.senderId] ?? []} size={16} />
                    </div>

                    {/* Reply preview */}
                    {msg.replyTo && (
                      <div className="bg-background border border-border rounded-lg px-3 py-1.5 text-xs text-muted-foreground line-clamp-1 w-full">
                        ↩ {msg.replyTo.isDeleted ? 'Deleted message' : msg.replyTo.content}
                      </div>
                    )}

                    {/* Bubble */}
                    <div className={`relative px-3 py-2 rounded-xl text-sm ${
                      msg.isDeleted
                        ? 'bg-background border border-border text-muted-foreground italic'
                        : isOwn
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-surface border border-border text-foreground'
                    }`}>
                      {msg.isDeleted ? 'This message was deleted' : msg.content}
                    </div>

                    {/* Reactions */}
                    {msg.reactions.length > 0 && (
                      <div className="flex gap-1 flex-wrap px-1">
                        {Object.entries(
                          msg.reactions.reduce<Record<string, number>>((acc, r) => {
                            acc[r.emoji] = (acc[r.emoji] ?? 0) + 1;
                            return acc;
                          }, {}),
                        ).map(([emoji, count]) => (
                          <span key={emoji} className="text-xs bg-surface border border-border rounded-pill px-2 py-0.5 font-semibold">
                            {emoji} {count}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Time + delete */}
                    <div className={`flex items-center gap-2 px-1 ${isOwn ? 'flex-row-reverse' : ''}`}>
                      <p className="text-xs text-muted-foreground">{formatTime(msg.sentAt)}</p>
                      {!msg.isDeleted && (
                        <button
                          onClick={() => handleDelete(msg.id)}
                          disabled={deletingId === msg.id}
                          className="text-xs text-muted-foreground hover:text-destructive-text transition opacity-0 group-hover:opacity-100 disabled:opacity-40"
                        >
                          {deletingId === msg.id ? '…' : 'Delete'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {archived ? (
        <p className="border-t border-border p-4 shrink-0 text-sm text-center text-muted-foreground">
          This channel is archived. Restore it to let people post again.
        </p>
      ) : (
        <div className="border-t border-border p-4 shrink-0">
          {sendError && <p className="text-xs text-destructive mb-2">{sendError}</p>}
          <form onSubmit={handleSend} className="flex gap-3">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={connected ? 'Write a message…' : 'Connecting…'}
              disabled={sending || !connected}
              className="flex-1 bg-surface py-2.5 text-sm border border-border rounded-md px-4 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-focus-ring focus:border-focus-ring transition disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={sending || !input.trim() || !connected}
              className="bg-primary text-primary-foreground text-sm py-2.5 font-semibold px-4 rounded-md hover:bg-primary-hover transition disabled:bg-disabled disabled:text-disabled-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
            >
              {sending ? '…' : 'Send'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
