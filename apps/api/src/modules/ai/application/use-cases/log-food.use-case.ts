import { Injectable, Logger } from '@nestjs/common';
import { BadgesService } from '../../../badges/badges.service';
import { BadgeCriteriaType } from '../../../../common/enums';
import { AiRepository } from '../../infrastructure/persistence/ai.repository';
import { NotFoundError, ValidationError } from '../../../../common/errors';
import { localDate } from '../../../../common/time/local-date';
import { FOOD_LOG_EDIT_WINDOW_DAYS, isEditableFoodLogDate } from '../../domain/food-log-window';
import type { LogFoodDto } from '../../presentation/dto/log-food.dto';

@Injectable()
export class LogFoodUseCase {
  private readonly logger = new Logger(LogFoodUseCase.name);

  constructor(
    private readonly aiRepository: AiRepository,
    private readonly badges: BadgesService,
  ) {}

  /** Logs a meal now, or on an earlier day (`dto.date`, gym timezone) within the edit window. */
  async execute(memberId: string, gymId: string, dto: LogFoodDto) {
    const timezone = await this.aiRepository.findMemberGymTimezone(memberId, gymId);
    if (!timezone) throw new NotFoundError('Member not found', 'MEMBER_NOT_FOUND');

    const today = localDate(new Date(), timezone);
    let loggedAt: Date | undefined;
    if (dto.date && dto.date !== today) {
      if (!isEditableFoodLogDate(today, dto.date)) {
        throw new ValidationError(
          `Meals can be added for today and the last ${FOOD_LOG_EDIT_WINDOW_DAYS} days`,
          'FOOD_LOG_DATE_OUT_OF_RANGE',
        );
      }
      loggedAt = await this.aiRepository.middayOf(dto.date, timezone);
    }

    const log = await this.aiRepository.createFoodLog(memberId, {
      description: dto.description,
      calories: dto.calories,
      proteinG: dto.proteinG,
      carbsG: dto.carbsG,
      fatG: dto.fatG,
      loggedAt,
    });
    if (loggedAt) this.logger.log(`Meal backdated: log=${log.id} gym=${gymId} member=${memberId} date=${dto.date}`);
    // Meals feed the nutrition badges; fire-and-forget, as after a workout.
    void this.badges.checkAuto(memberId, gymId, [BadgeCriteriaType.NUTRITION_MONTHS]);
    return log;
  }
}
