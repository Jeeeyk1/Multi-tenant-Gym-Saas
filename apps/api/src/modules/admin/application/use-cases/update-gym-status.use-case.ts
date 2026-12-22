import { Injectable, Logger } from '@nestjs/common';
import { AdminRepository } from '../../infrastructure/persistence/admin.repository';
import { SessionRevocationService } from '../../../identity/application/services/session-revocation.service';
import { AdminErrorCode, GymStatus, SessionEndReason } from '../../../../common/enums';
import { NotFoundError } from '../../../../common/errors';

@Injectable()
export class UpdateGymStatusUseCase {
  private readonly logger = new Logger(UpdateGymStatusUseCase.name);

  constructor(
    private readonly repo: AdminRepository,
    private readonly sessions: SessionRevocationService,
  ) {}

  /**
   * Suspending a gym also ends every session issued for it (refresh tokens and chat sockets), so
   * nobody keeps using it on an old sign-in. Access tokens already out last at most 15 minutes.
   */
  async execute(gymId: string, status: 'ACTIVE' | 'SUSPENDED') {
    if (!(await this.repo.findGymStatus(gymId))) throw new NotFoundError('Gym not found', AdminErrorCode.GYM_NOT_FOUND);

    const gym = await this.repo.updateGymStatus(gymId, status);
    this.logger.log(`gym status changed gym=${gymId} status=${status}`);
    if (status === GymStatus.SUSPENDED) {
      await this.sessions.endAllGymSessions(gymId, SessionEndReason.GYM_SUSPENDED);
    }
    return gym;
  }
}
