import { Injectable, Logger } from '@nestjs/common';
import { MembersRepository } from '../../infrastructure/persistence/members.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

/**
 * Removes the caller's push token on sign-out, so the device stops getting this person's pushes.
 * Only a row that belongs to the caller is deleted: a token registered to someone else is left alone,
 * and the answer is the same either way (nothing is revealed about other people's devices).
 */
@Injectable()
export class UnregisterDeviceTokenUseCase {
  private readonly logger = new Logger(UnregisterDeviceTokenUseCase.name);

  constructor(private readonly membersRepository: MembersRepository) {}

  async execute(gymId: string, token: string, user: AuthenticatedUser): Promise<void> {
    const removed = await this.membersRepository.deleteDeviceToken(user.sub, token);
    if (removed > 0) this.logger.debug(`push token removed user=${user.sub} gym=${gymId}`);
  }
}
