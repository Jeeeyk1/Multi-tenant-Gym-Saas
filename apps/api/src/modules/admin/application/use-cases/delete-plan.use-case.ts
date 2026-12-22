import { Injectable } from '@nestjs/common';
import { AdminErrorCode } from '../../../../common/enums';
import { NotFoundError } from '../../../../common/errors';
import { AdminRepository } from '../../infrastructure/persistence/admin.repository';

@Injectable()
export class DeletePlanUseCase {
  constructor(private readonly repo: AdminRepository) {}

  /** Deleting a plan that is already gone answers 404 PLAN_NOT_FOUND. */
  async execute(id: string): Promise<void> {
    if (!(await this.repo.findPlan(id))) throw new NotFoundError('Plan not found', AdminErrorCode.PLAN_NOT_FOUND);
    await this.repo.deletePlan(id);
  }
}
