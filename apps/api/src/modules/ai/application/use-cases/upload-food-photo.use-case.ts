import { Inject, Injectable } from '@nestjs/common';
import { PHOTO_MAX_SIZE, STORAGE_PORT, StoragePort } from '../../../../common/adapters/storage/storage.port';
import { foodPhotoFolder } from '../food-photo';
import { UploadLimits } from '../../../../common/uploads/upload-limits';

@Injectable()
export class UploadFoodPhotoUseCase {
  constructor(
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
    private readonly uploadLimits: UploadLimits,
  ) {}

  /** `uploaderId` is the caller (the member, or staff logging for them); the quota is theirs. */
  async execute(memberId: string, buffer: Buffer, uploaderId: string): Promise<{ url: string }> {
    await this.uploadLimits.assertCanUpload('food-photo', uploaderId);
    const result = await this.storage.uploadImage(buffer, {
      folder: foodPhotoFolder(memberId),
      maxSize: PHOTO_MAX_SIZE,
    });
    return { url: result.url };
  }
}
