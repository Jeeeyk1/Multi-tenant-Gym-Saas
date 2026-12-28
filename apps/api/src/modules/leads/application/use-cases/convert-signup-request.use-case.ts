import { Injectable } from '@nestjs/common';
import { LeadsRepository } from '../../infrastructure/persistence/leads.repository';
import { AdminAuditAction, AdminAuditTargetType, AdminErrorCode, SignupRequestStatus } from '../../../../common/enums';
import { AdminAuditService } from '../../../admin-audit/application/services/admin-audit.service';
import type { AdminActor } from '../../../admin-audit/application/admin-actor';
import { ConflictError, NotFoundError } from '../../../../common/errors';

/**
 * Marks a signup request CONVERTED and links the gym created for it. The admin app calls this
 * right after successfully provisioning the gym via the normal `POST /admin/gyms` flow (Flow A)
 * — this use case does not provision anything itself, it just closes the loop on the lead.
 */
@Injectable()
export class ConvertSignupRequestUseCase {
  constructor(
    private readonly repo: LeadsRepository,
    private readonly audit: AdminAuditService,
  ) {}

  async execute(id: string, gymId: string, actor: AdminActor) {
    const request = await this.repo.findById(id);
    if (!request) throw new NotFoundError('Signup request not found', 'SIGNUP_REQUEST_NOT_FOUND');
    if (request.status === SignupRequestStatus.CONVERTED) {
      throw new ConflictError('This signup request was already converted', 'SIGNUP_REQUEST_ALREADY_CONVERTED');
    }
    if (!(await this.repo.findGym(gymId))) throw new NotFoundError('Gym not found', AdminErrorCode.GYM_NOT_FOUND);

    const converted = await this.repo.markConverted(id, gymId);
    await this.audit.recordAfter(actor, {
      action: AdminAuditAction.SIGNUP_REQUEST_CONVERTED,
      targetType: AdminAuditTargetType.SIGNUP_REQUEST,
      targetId: id,
      before: { status: request.status },
      after: { status: SignupRequestStatus.CONVERTED, gymId },
    });
    return converted;
  }
}
