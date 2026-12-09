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

  it('caps macros at what the DECIMAL(6,2) columns hold, on create and edit', () => {
    const tooMuch = { proteinG: 99999, carbsG: 10000, fatG: 9999.95 };
    expect(errors(LogFoodDto, { description: 'Feast', ...tooMuch })).toEqual(['proteinG', 'carbsG', 'fatG']);
    expect(errors(UpdateFoodLogDto, tooMuch)).toEqual(['proteinG', 'carbsG', 'fatG']);
    expect(errors(LogFoodDto, { description: 'Feast', proteinG: 9999.9, carbsG: 0, fatG: 12.5 })).toEqual([]);
  });

  it('accepts only an https photoUrl', () => {
    const photoUrl = 'https://res.cloudinary.com/demo/image/upload/v1/members/m1/food-logs/a.jpg';
    expect(errors(LogFoodDto, { description: 'Eggs', photoUrl })).toEqual([]);
    expect(errors(LogFoodDto, { description: 'Eggs', photoUrl: 'http://example.com/a.jpg' })).toEqual(['photoUrl']);
    expect(errors(LogFoodDto, { description: 'Eggs', photoUrl: 'not a url' })).toEqual(['photoUrl']);
  });
});
