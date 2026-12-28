/** What a system admin did, as recorded in admin_audit_log.action (migration 0079). */
export enum AdminAuditAction {
  GYM_CREATED                  = 'GYM_CREATED',
  GYM_STATUS_CHANGED           = 'GYM_STATUS_CHANGED',
  TRIAL_EXTENDED               = 'TRIAL_EXTENDED',
  OWNER_INVITE_RESENT          = 'OWNER_INVITE_RESENT',
  SIGNUP_REQUEST_STATUS_CHANGED = 'SIGNUP_REQUEST_STATUS_CHANGED',
  SIGNUP_REQUEST_CONVERTED     = 'SIGNUP_REQUEST_CONVERTED',
  PLAN_CREATED                 = 'PLAN_CREATED',
  PLAN_UPDATED                 = 'PLAN_UPDATED',
  PLAN_DELETED                 = 'PLAN_DELETED',
  BILLING_PLAN_AI_CAPS_CHANGED = 'BILLING_PLAN_AI_CAPS_CHANGED',
  INVOICE_VERIFIED             = 'INVOICE_VERIFIED',
  INVOICE_REJECTED             = 'INVOICE_REJECTED',
  ORGANIZATION_CREATED         = 'ORGANIZATION_CREATED',
}

/** The kind of record an admin change applies to (admin_audit_log.target_type). */
export enum AdminAuditTargetType {
  GYM            = 'GYM',
  SUBSCRIPTION   = 'SUBSCRIPTION',
  SIGNUP_REQUEST = 'SIGNUP_REQUEST',
  SAAS_PLAN      = 'SAAS_PLAN',
  BILLING_PLAN   = 'BILLING_PLAN',
  INVOICE        = 'INVOICE',
  ORGANIZATION   = 'ORGANIZATION',
}
