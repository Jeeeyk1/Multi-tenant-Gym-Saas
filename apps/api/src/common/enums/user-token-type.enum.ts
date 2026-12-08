/**
 * One-time token kinds in `user_tokens.type`. Must match the `user_tokens_type_check`
 * constraint (db/migrations/0030). Staff and owner invites both use INVITE.
 */
export enum UserTokenType {
  EMAIL_VERIFICATION = 'EMAIL_VERIFICATION',
  PASSWORD_RESET = 'PASSWORD_RESET',
  INVITE = 'INVITE',
  MEMBER_INVITE = 'MEMBER_INVITE',
}
