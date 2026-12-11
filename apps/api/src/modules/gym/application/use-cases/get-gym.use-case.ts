import { Injectable } from '@nestjs/common';
import { NotFoundError } from '../../../../common/errors';
import { GymRepository } from '../../infrastructure/persistence/gym.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { assertGymAccess } from '../../../../common/auth/authorization';

@Injectable()
export class GetGymUseCase {
  constructor(private readonly repo: GymRepository) {}

  async execute(gymId: string, caller: AuthenticatedUser) {
    // Checked before the lookup, so another gym's id answers 403 whether or not it exists.
    assertGymAccess(caller, gymId);

    const gym = await this.repo.findById(gymId);
    if (!gym) throw new NotFoundError('Gym not found', 'GYM_NOT_FOUND');
    return gym;
  }
}
