import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { LogFoodDto, UpdateFoodLogDto } from './log-food.dto';

function errors<T extends object>(cls: new () => T, body: object) {
  return validateSync(plainToInstance(cls, body) as object).map((e) => e.property);
}

describe('food log DTOs', () => {
  it('rejects a blank description on create', () => {
    expect(errors(LogFoodDto, { description: '   ' })).toEqual(['description']);
  });

  it('trims the description', () => {
    expect(plainToInstance(LogFoodDto, { description: '  Eggs  ' }).description).toBe('Eggs');
  });

  it('on edit, leaves an omitted description alone but rejects null and blank', () => {
    expect(errors(UpdateFoodLogDto, { calories: 300 })).toEqual([]);
    expect(errors(UpdateFoodLogDto, { description: null })).toEqual(['description']);
    expect(errors(UpdateFoodLogDto, { description: '  ' })).toEqual(['description']);
  });

  it('applies the same calorie limit to create and edit', () => {
    expect(errors(LogFoodDto, { description: 'Feast', calories: 10001 })).toEqual(['calories']);
    expect(errors(UpdateFoodLogDto, { calories: 10001 })).toEqual(['calories']);
  });
});
