import { Injectable, Logger } from '@nestjs/common';
import { BadgesService } from '../../../badges/badges.service';
import { BadgeCriteriaType } from '../../../../common/enums';
import { AiRepository, type UpdateFoodLogData } from '../../infrastructure/persistence/ai.repository';
import { NotFoundError, ValidationError } from '../../../../common/errors';
import { localDate } from '../../../../common/time/local-date';
import { FOOD_LOG_EDIT_WINDOW_DAYS, isEditableFoodLogDate } from '../../domain/food-log-window';

/** Edits or deletes one of the member's meals, if it was eaten within the edit window. */
@Injectable()
export class EditFoodLogUseCase {
  private readonly logger = new Logger(EditFoodLogUseCase.name);

  constructor(
    private readonly aiRepository: AiRepository,
    private readonly badges: BadgesService,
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
    await this.findEditable(memberId, gymId, logId);
    if (!(await this.aiRepository.deleteFoodLog(logId, memberId))) throw notFound();
    this.logger.log(`Meal deleted: log=${logId} gym=${gymId} member=${memberId} by=${actorUserId}`);
    void this.badges.checkAuto(memberId, gymId, [BadgeCriteriaType.NUTRITION_MONTHS]);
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
        'FOOD_LOG_TOO_OLD',
      );
    }
    return log;
  }
}

function notFound() {
  return new NotFoundError('Meal not found', 'FOOD_LOG_NOT_FOUND');
}
