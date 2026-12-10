import { Inject, Injectable } from '@nestjs/common';
import { PHOTO_MAX_SIZE, STORAGE_PORT, StoragePort } from '../../../../common/adapters/storage/storage.port';
import { foodPhotoFolder } from '../food-photo';

@Injectable()
export class UploadFoodPhotoUseCase {
  constructor(
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
  ) {}

  async execute(memberId: string, buffer: Buffer): Promise<{ url: string }> {
    const result = await this.storage.uploadImage(buffer, {
      folder: foodPhotoFolder(memberId),
      maxSize: PHOTO_MAX_SIZE,
    });
    return { url: result.url };
  }
}
