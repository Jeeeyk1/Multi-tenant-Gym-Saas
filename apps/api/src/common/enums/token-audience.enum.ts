/**
 * `aud` claim of the access tokens we sign. Each audience has its own verify path, so a token
 * minted for one surface is refused by the others.
 *
 * - APP       gym and organization tokens (web, mobile), signed with JWT_SECRET
 * - ADMIN     system admin console tokens, signed with JWT_ADMIN_SECRET
 * - ADMIN_MFA the short step between the admin password and the authenticator code; only the
 *             /auth/admin/mfa/* routes accept it. Signed with JWT_ADMIN_SECRET.
 */
export enum TokenAudience {
  APP = 'app',
  ADMIN = 'admin',
  ADMIN_MFA = 'admin-mfa',
}
