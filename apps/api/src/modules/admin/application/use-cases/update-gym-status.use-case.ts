import { Injectable, Logger } from '@nestjs/common';
import { AdminRepository } from '../../infrastructure/persistence/admin.repository';
import { SessionRevocationService } from '../../../identity/application/services/session-revocation.service';
import { AdminAuditAction, AdminAuditTargetType, AdminErrorCode, GymStatus, SessionEndReason } from '../../../../common/enums';
import { AdminAuditService } from '../../../admin-audit/application/services/admin-audit.service';
import type { AdminActor } from '../../../admin-audit/application/admin-actor';
import { NotFoundError } from '../../../../common/errors';

@Injectable()
export class UpdateGymStatusUseCase {
  private readonly logger = new Logger(UpdateGymStatusUseCase.name);

  constructor(
    private readonly repo: AdminRepository,
    private readonly sessions: SessionRevocationService,
    private readonly audit: AdminAuditService,
  ) {}

  /**
   * Suspending a gym also ends every session issued for it (refresh tokens and chat sockets), so
   * nobody keeps using it on an old sign-in. Access tokens already out last at most 15 minutes.
   */
  async execute(gymId: string, status: 'ACTIVE' | 'SUSPENDED', actor: AdminActor) {
    const current = await this.repo.findGymStatus(gymId);
    if (!current) throw new NotFoundError('Gym not found', AdminErrorCode.GYM_NOT_FOUND);

    const gym = await this.repo.updateGymStatus(
      gymId,
      status,
      this.audit.inTransaction(actor, {
        action: AdminAuditAction.GYM_STATUS_CHANGED,
        targetType: AdminAuditTargetType.GYM,
        targetId: gymId,
        before: { status: current.status },
        after: { status },
      }),
    );
    this.logger.log(`gym status changed gym=${gymId} status=${status} by=${actor.adminId}`);
    if (status === GymStatus.SUSPENDED) {
      await this.sessions.endAllGymSessions(gymId, SessionEndReason.GYM_SUSPENDED);
    }
    return gym;
  }
}
