import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { UpsertMyProfileDto } from './upsert-my-profile.dto';

const errors = (body: object) =>
  validateSync(plainToInstance(UpsertMyProfileDto, body), { whitelist: true, forbidNonWhitelisted: true }).map(
    (e) => e.property,
  );

describe('UpsertMyProfileDto allergies', () => {
  it('accepts allergens from the list, an empty list and a note up to 200 characters', () => {
    expect(errors({ allergies: ['PEANUTS', 'SHELLFISH'], allergyNote: 'k'.repeat(200) })).toEqual([]);
    expect(errors({ allergies: [], allergyNote: null })).toEqual([]);
  });

  it('refuses unknown allergens, duplicates, a non-array and a long note', () => {
    expect(errors({ allergies: ['KIWI'] })).toEqual(['allergies']);
    expect(errors({ allergies: ['EGGS', 'EGGS'] })).toEqual(['allergies']);
    expect(errors({ allergies: 'EGGS' })).toEqual(['allergies']);
    expect(errors({ allergyNote: 'k'.repeat(201) })).toEqual(['allergyNote']);
  });
});
