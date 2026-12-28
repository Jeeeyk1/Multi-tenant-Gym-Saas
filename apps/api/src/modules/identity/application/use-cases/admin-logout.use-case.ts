import { Injectable, Logger } from '@nestjs/common';
import type { SystemAdminAuthUser } from '../../../../common/types/auth.types';
import { IdentityRepository } from '../../infrastructure/persistence/identity.repository';

/**
 * Admin sign-out, revoked on the server: raises the admin's session_version, so the token (and any other
 * admin token issued at the same version, e.g. on another browser) is refused from the next request.
 * Admin tokens have no refresh token, so this is the whole session.
 */
@Injectable()
export class AdminLogoutUseCase {
  private readonly logger = new Logger(AdminLogoutUseCase.name);

  constructor(private readonly repo: IdentityRepository) {}

  async execute(admin: SystemAdminAuthUser): Promise<void> {
    const ended = await this.repo.endAdminSessions(admin.sub, admin.sessionVersion);
    this.logger.log(`admin signed out admin=${admin.sub}${ended ? '' : ' (session already ended)'}`);
  }
}
