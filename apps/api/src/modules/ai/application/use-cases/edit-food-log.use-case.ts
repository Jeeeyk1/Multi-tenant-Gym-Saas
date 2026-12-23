import { Inject, Injectable, Logger } from '@nestjs/common';
import { BadgesService } from '../../../badges/badges.service';
import { BadgeCriteriaType, FoodLogErrorCode } from '../../../../common/enums';
import { AiRepository, type UpdateFoodLogData } from '../../infrastructure/persistence/ai.repository';
import { NotFoundError, ValidationError } from '../../../../common/errors';
import { localDate } from '../../../../common/time/local-date';
import { FOOD_LOG_EDIT_WINDOW_DAYS, isEditableFoodLogDate } from '../../domain/food-log-window';
import { STORAGE_PORT, type StoragePort } from '../../../../common/adapters/storage/storage.port';
import { foodPhotoFolder } from '../food-photo';

/** Edits or deletes one of the member's meals, if it was eaten within the edit window. */
@Injectable()
export class EditFoodLogUseCase {
  private readonly logger = new Logger(EditFoodLogUseCase.name);

  constructor(
    private readonly aiRepository: AiRepository,
    private readonly badges: BadgesService,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
  ) {}

  /** `actorUserId` is who made the change: the member, or staff with members.edit. */
  async update(memberId: string, gymId: string, logId: string, data: UpdateFoodLogData, actorUserId: string) {
    await this.findEditable(memberId, gymId, logId);
    const log = await this.aiRepository.updateFoodLog(logId, memberId, data);
    if (!log) throw notFound();
    this.logger.log(
      `Meal edited: log=${logId} gym=${gymId} member=${memberId} by=${actorUserId} fields=${Object.keys(data).join(',')}`,
    );
    void this.badges.checkAuto(memberId, gymId, [BadgeCriteriaType.NUTRITION_MONTHS]);
    return log;
  }

  async remove(memberId: string, gymId: string, logId: string, actorUserId: string): Promise<void> {
    const log = await this.findEditable(memberId, gymId, logId);
    if (!(await this.aiRepository.deleteFoodLog(logId, memberId))) throw notFound();
    this.logger.log(`Meal deleted: log=${logId} gym=${gymId} member=${memberId} by=${actorUserId}`);
    void this.badges.checkAuto(memberId, gymId, [BadgeCriteriaType.NUTRITION_MONTHS]);
    // Cloud storage can take longer than the app waits, so the photo is removed after the response.
    if (log.photoUrl) void this.deletePhoto(log.photoUrl, { logId, gymId, memberId });
  }

  /**
   * Best effort, after the meal is gone: a leftover image is better than a delete that fails. Runs after the response
   * and never throws; every outcome is logged.
   */
  private async deletePhoto(url: string, ids: { logId: string; gymId: string; memberId: string }): Promise<void> {
    const where = `log=${ids.logId} gym=${ids.gymId} member=${ids.memberId}`;
    // Started and finished lines, so a clean-up lost to a restart shows up as a start with no finish.
    this.logger.log(`Meal photo clean-up started: ${where}`);
    try {
      // Another meal can carry the same photo (e.g. a meal logged again).
      if (await this.aiRepository.isFoodPhotoInUse(ids.memberId, url)) {
        this.logger.log(`Meal photo clean-up finished, photo kept (another meal uses it): ${where}`);
        return;
      }
      const deleted = await this.storage.deleteImageByUrl(url, [foodPhotoFolder(ids.memberId)]);
      if (deleted) this.logger.log(`Meal photo clean-up finished: ${where}`);
      else this.logger.warn(`Meal photo left in place (not ours, or already gone): ${where}`);
    } catch (err) {
      this.logger.error(`Meal photo not deleted: ${where}`, err instanceof Error ? err.stack : String(err));
    }
  }

  private async findEditable(memberId: string, gymId: string, logId: string) {
    const timezone = await this.aiRepository.findMemberGymTimezone(memberId, gymId);
    if (!timezone) throw new NotFoundError('Member not found', 'MEMBER_NOT_FOUND');

    const log = await this.aiRepository.findFoodLog(logId, memberId);
    if (!log) throw notFound();

    const today = localDate(new Date(), timezone);
    if (!isEditableFoodLogDate(today, localDate(log.loggedAt, timezone))) {
      this.logger.warn(`Meal change refused, too old: log=${logId} gym=${gymId} member=${memberId}`);
      throw new ValidationError(
        `Meals older than ${FOOD_LOG_EDIT_WINDOW_DAYS} days can't be changed`,
        FoodLogErrorCode.FOOD_LOG_TOO_OLD,
      );
    }
    return log;
  }
}

function notFound() {
  return new NotFoundError('Meal not found', FoodLogErrorCode.FOOD_LOG_NOT_FOUND);
}
