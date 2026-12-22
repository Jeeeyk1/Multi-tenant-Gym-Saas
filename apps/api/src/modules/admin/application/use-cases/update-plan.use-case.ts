import { Injectable } from '@nestjs/common';
import { AdminErrorCode } from '../../../../common/enums';
import { NotFoundError } from '../../../../common/errors';
import { AdminRepository } from '../../infrastructure/persistence/admin.repository';

export interface UpdatePlanInput {
  name?: string;
  description?: string;
  priceMonthly?: number;
  priceYearly?: number;
  memberLimit?: number;
  features?: string[];
  isPopular?: boolean;
  isActive?: boolean;
  sortOrder?: number;
}

@Injectable()
export class UpdatePlanUseCase {
  constructor(private readonly repo: AdminRepository) {}

  async execute(id: string, input: UpdatePlanInput) {
    if (!(await this.repo.findPlan(id))) throw new NotFoundError('Plan not found', AdminErrorCode.PLAN_NOT_FOUND);
    return this.repo.updatePlan(id, input);
  }
}
