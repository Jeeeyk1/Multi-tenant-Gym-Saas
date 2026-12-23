/** Refusals of a session that was valid when issued. */
export enum SessionErrorCode {
  /**
   * 401: the access token rests on a membership that no longer signs in here (removed, deleted or suspended).
   * The client's refresh fails too, so it signs out.
   */
  SESSION_ENDED = 'SESSION_ENDED',
}
