import { Injectable, Logger } from '@nestjs/common';
import { AiRepository, type UpdateFoodLogData } from '../../infrastructure/persistence/ai.repository';
import { NotFoundError, ValidationError } from '../../../../common/errors';
import { localDate } from '../../../../common/time/local-date';
import { FOOD_LOG_EDIT_WINDOW_DAYS, isEditableFoodLogDate } from '../../domain/food-log-window';

/** Edits or deletes one of the member's meals, if it was eaten within the edit window. */
@Injectable()
export class EditFoodLogUseCase {
  private readonly logger = new Logger(EditFoodLogUseCase.name);

  constructor(private readonly aiRepository: AiRepository) {}

  async update(memberId: string, gymId: string, logId: string, data: UpdateFoodLogData) {
    await this.findEditable(memberId, gymId, logId);
    const log = await this.aiRepository.updateFoodLog(logId, data);
    this.logger.log(`Meal edited: log=${logId} gym=${gymId} member=${memberId}`);
    return log;
  }

  async remove(memberId: string, gymId: string, logId: string): Promise<void> {
    await this.findEditable(memberId, gymId, logId);
    await this.aiRepository.deleteFoodLog(logId);
    this.logger.log(`Meal deleted: log=${logId} gym=${gymId} member=${memberId}`);
  }

  private async findEditable(memberId: string, gymId: string, logId: string) {
    const timezone = await this.aiRepository.findMemberGymTimezone(memberId, gymId);
    if (!timezone) throw new NotFoundError('Member not found', 'MEMBER_NOT_FOUND');

    const log = await this.aiRepository.findFoodLog(logId, memberId);
    if (!log) throw new NotFoundError('Meal not found', 'FOOD_LOG_NOT_FOUND');

    const today = localDate(new Date(), timezone);
    if (!isEditableFoodLogDate(today, localDate(log.loggedAt, timezone))) {
      throw new ValidationError(
        `Meals older than ${FOOD_LOG_EDIT_WINDOW_DAYS} days can't be changed`,
        'FOOD_LOG_TOO_OLD',
      );
    }
    return log;
  }
}
