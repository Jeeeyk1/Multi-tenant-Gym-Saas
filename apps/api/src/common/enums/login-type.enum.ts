/** Which sign-in route an attempt came through. Failed-attempt counters are kept per type. */
export enum LoginType {
  ORG   = 'org',
  GYM   = 'gym',
  ADMIN = 'admin',
}
