import { Inject, Injectable } from '@nestjs/common';
import { STORAGE_PORT, StoragePort } from '../../../../common/adapters/storage/storage.port';

/** Where a member's food photos are stored. Meal analysis only accepts photos from this folder. */
export function foodPhotoFolder(memberId: string): string {
  return `members/${memberId}/food-logs`;
}

@Injectable()
export class UploadFoodPhotoUseCase {
  constructor(
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
  ) {}

  async execute(memberId: string, buffer: Buffer): Promise<{ url: string }> {
    const result = await this.storage.uploadImage(buffer, {
      folder: foodPhotoFolder(memberId),
    });
    return { url: result.url };
  }
}
