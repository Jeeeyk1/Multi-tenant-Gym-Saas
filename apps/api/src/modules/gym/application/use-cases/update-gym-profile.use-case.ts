import { Injectable } from '@nestjs/common';
import { GymRepository } from '../../infrastructure/persistence/gym.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { assertGymAccess, assertPermission } from '../../../../common/auth/authorization';
import { Permission } from '../../../../common/enums';

/** Missing fields are left as they are; null clears a text field. */
export interface UpdateGymProfileInput {
  description?: string | null;
  logoUrl?: string | null;
  coverPhotoUrl?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  facebookUrl?: string | null;
  instagramUrl?: string | null;
  primaryColor?: string;
  secondaryColor?: string;
  accentColor?: string;
}

@Injectable()
export class UpdateGymProfileUseCase {
  constructor(private readonly repo: GymRepository) {}

  async execute(gymId: string, input: UpdateGymProfileInput, caller: AuthenticatedUser) {
    // Org tokens: GymAccessGuard already limited the gym to the caller's organization.
    assertGymAccess(caller, gymId);
    assertPermission(caller, Permission.GYM_SETTINGS);
    return this.repo.updateProfile(gymId, input);
  }
}
