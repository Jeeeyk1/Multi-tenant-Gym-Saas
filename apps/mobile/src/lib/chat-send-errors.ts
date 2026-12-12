import { ChannelErrorCode, ChatSendErrorCode } from '../constants/enums';

/** Why a chat message wasn't sent, in plain words. Never the server's own text. */
export function chatSendErrorMessage(code: string | undefined): string {
  switch (code) {
    case ChatSendErrorCode.CHAT_RATE_LIMITED:
      return "You're sending messages too quickly. Wait a moment, then send it again.";
    case ChatSendErrorCode.MEMBERSHIP_NOT_ACTIVE:
      return 'Your membership isn’t active, so you can’t post in chat right now.';
    case ChannelErrorCode.NOT_CONVERSATION_MEMBER:
      return 'You’re no longer in this channel, so your message wasn’t sent.';
    case ChannelErrorCode.CONVERSATION_NOT_FOUND:
    case ChannelErrorCode.CHANNEL_NOT_FOUND:
      return 'This chat is no longer available.';
    case ChatSendErrorCode.REPLY_TARGET_NOT_FOUND:
      return 'The message you replied to was removed. Send yours without the reply.';
    case ChatSendErrorCode.VALIDATION_FAILED:
      return 'This message can’t be sent. Check it isn’t empty or too long.';
    case ChatSendErrorCode.SUBSCRIPTION_INACTIVE:
      return 'Chat is paused for this gym right now.';
    default:
      return 'Your message wasn’t sent. Try again.';
  }
}
