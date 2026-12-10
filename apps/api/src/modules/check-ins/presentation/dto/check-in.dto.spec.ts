import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CheckInDto } from './check-in.dto';
import { AwardCustomBadgeDto } from '../../../badges/presentation/dto/award-custom-badge.dto';
import { SubmitPrDto } from '../../../leaderboard/presentation/dto/submit-pr.dto';

function errors<T extends object>(cls: new () => T, body: object) {
  return validateSync(plainToInstance(cls, body) as object).map((e) => e.property);
}

/** A dev seed member id: uuid-shaped, but with no version or variant digit. */
const SEED_MEMBER_ID = '00000000-0000-0000-0000-000000000006';
const RANDOM_MEMBER_ID = '3f2b8c1e-1d2a-4c3b-9e8f-1a2b3c4d5e6f';

describe('member id validation in staff DTOs', () => {
  it('accepts any uuid-shaped member id for a staff check-in, and refuses anything else', () => {
    for (const memberId of [SEED_MEMBER_ID, RANDOM_MEMBER_ID]) {
      expect(errors(CheckInDto, { method: 'MANUAL_STAFF', memberId })).toEqual([]);
    }
    expect(errors(CheckInDto, { method: 'MANUAL_STAFF', memberId: 'abc' })).toEqual(['memberId']);
    expect(errors(CheckInDto, { method: 'MANUAL_STAFF', memberId: `${SEED_MEMBER_ID}0` })).toEqual(['memberId']);
  });

  it('accepts a seed member id when awarding a custom badge', () => {
    expect(errors(AwardCustomBadgeDto, { memberId: SEED_MEMBER_ID, customBadgeId: RANDOM_MEMBER_ID })).toEqual([]);
    expect(errors(AwardCustomBadgeDto, { memberId: 'abc', customBadgeId: RANDOM_MEMBER_ID })).toEqual(['memberId']);
  });

  it('accepts a seed member id when staff submit a PR for a member', () => {
    const pr = { exerciseId: RANDOM_MEMBER_ID, weightKg: 100, reps: 5, photoUrl: 'https://example.com/p.jpg' };
    expect(errors(SubmitPrDto, { ...pr, memberId: SEED_MEMBER_ID })).toEqual([]);
    expect(errors(SubmitPrDto, { ...pr, memberId: 'abc' })).toEqual(['memberId']);
  });
});
