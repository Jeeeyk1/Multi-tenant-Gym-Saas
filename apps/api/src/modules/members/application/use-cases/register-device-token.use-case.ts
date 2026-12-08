import { Injectable, Logger } from '@nestjs/common';
import { MembersRepository } from '../../infrastructure/persistence/members.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import type { RegisterDeviceTokenDto } from '../../presentation/dto/register-device-token.dto';

/**
 * Registers the caller's push token for the gym in the URL. The user always comes from the access token,
 * never the body, so nobody can register a token for someone else. A token identifies one device: when
 * another person signs in on that device, the token moves to them (the previous person stops getting
 * pushes there), and the move is logged. The token value itself is never logged.
 */
@Injectable()
export class RegisterDeviceTokenUseCase {
  private readonly logger = new Logger(RegisterDeviceTokenUseCase.name);

  constructor(private readonly membersRepository: MembersRepository) {}

  async execute(gymId: string, dto: RegisterDeviceTokenDto, user: AuthenticatedUser): Promise<void> {
    const saved = await this.membersRepository.upsertDeviceToken(user.sub, gymId, dto.token, dto.platform);
    if (saved.previousUserId && saved.previousUserId !== user.sub) {
      this.logger.log(
        `push token moved to another person token=${saved.id} from=${saved.previousUserId} to=${user.sub} gym=${gymId}`,
      );
    } else if (saved.previousGymId && saved.previousGymId !== gymId) {
      this.logger.debug(`push token moved to another gym token=${saved.id} user=${user.sub} gym=${gymId}`);
    }
  }
}
