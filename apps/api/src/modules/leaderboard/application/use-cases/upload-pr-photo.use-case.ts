import { Inject, Injectable } from '@nestjs/common';
import { PHOTO_MAX_SIZE, STORAGE_PORT, StoragePort } from '../../../../common/adapters/storage/storage.port';
import { assertAnyPermission, assertGymAccess } from '../../../../common/auth/authorization';
import { Permission } from '../../../../common/enums';
import { prPhotoFolder } from '../pr-photo';
import { UploadLimits } from '../../../../common/uploads/upload-limits';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

/** Stores a PR proof photo. Only people who may submit a PR (for themselves or for a member) can upload one. */
@Injectable()
export class UploadPrPhotoUseCase {
  constructor(
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
    private readonly uploadLimits: UploadLimits,
  ) {}

  async execute(gymId: string, buffer: Buffer, caller: AuthenticatedUser): Promise<{ url: string }> {
    assertGymAccess(caller, gymId);
    assertAnyPermission(
      caller,
      Permission.LEADERBOARD_SUBMIT_SELF,
      Permission.LEADERBOARD_SUBMIT,
      Permission.LEADERBOARD_REVIEW,
    );
    await this.uploadLimits.assertCanUpload('pr-photo', caller.sub);
    const result = await this.storage.uploadImage(buffer, {
      folder: prPhotoFolder(gymId, caller.sub),
      maxSize: PHOTO_MAX_SIZE,
    });
    return { url: result.url };
  }
}
