/** Error codes for creating and editing announcements. */
export enum AnnouncementErrorCode {
  /** expiresAt is now or earlier: members would never see the post. */
  ANNOUNCEMENT_EXPIRY_IN_PAST = 'ANNOUNCEMENT_EXPIRY_IN_PAST',
  /** expiresAt is at or before publishAt: the post would expire before it is published. */
  ANNOUNCEMENT_EXPIRY_BEFORE_PUBLISH = 'ANNOUNCEMENT_EXPIRY_BEFORE_PUBLISH',
}
