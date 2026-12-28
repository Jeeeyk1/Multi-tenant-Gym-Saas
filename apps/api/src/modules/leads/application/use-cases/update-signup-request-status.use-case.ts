import { Injectable } from '@nestjs/common';
import { LeadsRepository } from '../../infrastructure/persistence/leads.repository';
import { AdminAuditAction, AdminAuditTargetType, SignupRequestStatus } from '../../../../common/enums';
import { AdminAuditService } from '../../../admin-audit/application/services/admin-audit.service';
import type { AdminActor } from '../../../admin-audit/application/admin-actor';
import { ConflictError, NotFoundError } from '../../../../common/errors';

@Injectable()
export class UpdateSignupRequestStatusUseCase {
  constructor(
    private readonly repo: LeadsRepository,
    private readonly audit: AdminAuditService,
  ) {}

  async execute(
    id: string,
    status: SignupRequestStatus.CONTACTED | SignupRequestStatus.REJECTED,
    notes: string | undefined,
    actor: AdminActor,
  ) {
    const request = await this.repo.findById(id);
    if (!request) throw new NotFoundError('Signup request not found', 'SIGNUP_REQUEST_NOT_FOUND');
    if (request.status === SignupRequestStatus.CONVERTED) {
      throw new ConflictError('This signup request was already converted', 'SIGNUP_REQUEST_ALREADY_CONVERTED');
    }

    const updated = await this.repo.updateStatus(id, status, notes);
    // Notes are free text about a person, so the entry only says whether they changed.
    await this.audit.recordAfter(actor, {
      action: AdminAuditAction.SIGNUP_REQUEST_STATUS_CHANGED,
      targetType: AdminAuditTargetType.SIGNUP_REQUEST,
      targetId: id,
      before: { status: request.status },
      after: { status, notesChanged: notes !== undefined },
    });
    return updated;
  }
}
