/** Organization roles — must match the organization_members.role check constraint (migration 0003). */
export enum OrgRole {
  OWNER = 'OWNER',
  CO_OWNER = 'CO_OWNER',
  ORG_ADMIN = 'ORG_ADMIN',
}
