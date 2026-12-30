import { Logger } from '@nestjs/common';
import type { StoragePort } from '../../../common/adapters/storage/storage.port';

/**
 * Removes a deleted or removed member's photos from storage. Runs after the response (cloud storage can take
 * longer than the app waits), never throws, and logs every failure.
 */
export class MemberPhotoCleanup {
  constructor(
    private readonly storage: StoragePort,
    private readonly logger: Logger,
  ) {}

  async run(gymId: string, memberId: string, photoUrls: string[]): Promise<void> {
    // Started and finished lines, so a clean-up lost to a restart shows up as a start with no finish.
    this.logger.log(`photo clean-up started gym=${gymId} member=${memberId} photos=${photoUrls.length}`);
    try {
      await Promise.all([
        ...photoUrls.map((url) => this.deletePhoto(url, gymId, memberId)),
        this.deleteMemberUploads(gymId, memberId),
      ]);
      this.logger.log(`photo clean-up finished gym=${gymId} member=${memberId}`);
    } catch (err) {
      this.logger.error(`photo clean-up failed gym=${gymId} member=${memberId}`, err instanceof Error ? err.stack : String(err));
    }
  }

  /** Everything under the member's own folder, including food photos never attached to a meal or whose meal was deleted. */
  private async deleteMemberUploads(gymId: string, memberId: string): Promise<void> {
    try {
      const deleted = await this.storage.deleteImagesByPrefix(`members/${memberId}/`);
      this.logger.log(`member uploads deleted gym=${gymId} member=${memberId} count=${deleted}`);
    } catch (err) {
      this.logger.error(`member uploads not deleted gym=${gymId} member=${memberId}`, err instanceof Error ? err.stack : String(err));
    }
  }

  private async deletePhoto(url: string, gymId: string, memberId: string): Promise<void> {
    // Only the folders this member's uploads go to (see upload-food-photo and upload-pr-photo).
    const folders = [`members/${memberId}`, `gyms/${gymId}/leaderboard`];
    try {
      const deleted = await this.storage.deleteImageByUrl(url, folders);
      if (!deleted) this.logger.warn(`photo left in place (not in this member's folders, or already gone) member=${memberId}`);
    } catch (err) {
      this.logger.error(`photo not deleted member=${memberId}`, err instanceof Error ? err.stack : String(err));
    }
  }
}
