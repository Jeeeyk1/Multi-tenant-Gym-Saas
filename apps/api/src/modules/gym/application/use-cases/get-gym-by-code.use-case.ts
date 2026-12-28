import { Injectable } from '@nestjs/common';
import { NotFoundError } from '../../../../common/errors';
import { GymRepository } from '../../infrastructure/persistence/gym.repository';

/** The public, branded login view of a gym. */
export interface GymBranding {
  name: string;
  code: string;
  logoUrl: string | null;
  primaryColor: string | null;
  secondaryColor: string | null;
}

/**
 * Public: anyone with a gym code can call it, so it answers only what the branded login page shows
 * (name and branding), never the gym's id, status or location.
 */
@Injectable()
export class GetGymByCodeUseCase {
  constructor(private readonly repo: GymRepository) {}

  async execute(code: string): Promise<GymBranding> {
    const gym = await this.repo.findBrandingByCode(code);
    if (!gym) throw new NotFoundError('Gym not found', 'GYM_NOT_FOUND');
    return {
      name: gym.name,
      code: gym.code,
      logoUrl: gym.profile?.logoUrl ?? null,
      primaryColor: gym.profile?.primaryColor ?? null,
      secondaryColor: gym.profile?.secondaryColor ?? null,
    };
  }
}
