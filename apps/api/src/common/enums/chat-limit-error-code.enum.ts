/** Error codes for the chat abuse limits. */
export enum ChatLimitErrorCode {
  /** Too many messages or reactions in a short time. */
  CHAT_RATE_LIMITED = 'CHAT_RATE_LIMITED',
  /** The person already has the maximum number of different reactions on this message. */
  REACTION_LIMIT_REACHED = 'REACTION_LIMIT_REACHED',
}
