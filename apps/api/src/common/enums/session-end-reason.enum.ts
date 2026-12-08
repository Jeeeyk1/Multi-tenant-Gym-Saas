/** Why a person's sessions at a gym were ended (logged with the revocation). */
export enum SessionEndReason {
  STAFF_DEACTIVATED = 'STAFF_DEACTIVATED',
  STAFF_NO_ROLES    = 'STAFF_NO_ROLES',
  MEMBER_SUSPENDED  = 'MEMBER_SUSPENDED',
  MEMBER_REMOVED    = 'MEMBER_REMOVED',
  ACCOUNT_DELETED   = 'ACCOUNT_DELETED',
}
