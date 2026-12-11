/** Error codes for PR submissions. */
export enum LeaderboardErrorCode {
  /** photoUrl is not a photo the submitter uploaded through POST leaderboard/photos for this gym. */
  PR_PHOTO_NOT_ALLOWED = 'PR_PHOTO_NOT_ALLOWED',
  /** The submission was already approved or rejected (possibly by another reviewer a moment ago). */
  SUBMISSION_NOT_PENDING = 'SUBMISSION_NOT_PENDING',
  /** Nobody reviews their own PR, or one they submitted. */
  SELF_REVIEW_NOT_ALLOWED = 'SELF_REVIEW_NOT_ALLOWED',
  /** Staff submit PRs only for active members. */
  MEMBER_NOT_ACTIVE = 'MEMBER_NOT_ACTIVE',
}
