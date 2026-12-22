import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CreatePlanDto } from './create-plan.dto';
import { UpdatePlanDto } from './update-plan.dto';
import { MAX_PLAN_DURATION_DAYS, MAX_PLAN_PRICE } from '../../domain/plan-limits';

const errors = (dto: new () => object, body: object) =>
  validateSync(plainToInstance(dto, body), { whitelist: true, forbidNonWhitelisted: true }).map((e) => e.property);

const valid = { name: 'Monthly', type: 'MONTHLY', price: 1500, durationDays: 30 };

describe('plan DTO limits', () => {
  it('accepts a plan at every limit', () => {
    const atLimits = {
      name: 'n'.repeat(100),
      type: 't'.repeat(50),
      description: 'd'.repeat(2000),
      price: MAX_PLAN_PRICE,
      durationDays: MAX_PLAN_DURATION_DAYS,
    };
    expect(errors(CreatePlanDto, atLimits)).toEqual([]);
    expect(errors(UpdatePlanDto, atLimits)).toEqual([]);
  });

  it.each([
    ['name', { name: 'n'.repeat(101) }],
    ['type', { type: 't'.repeat(51) }],
    ['description', { description: 'd'.repeat(2001) }],
    ['price', { price: 99_999_999_999 }],
    ['durationDays', { durationDays: 99_999_999 }],
    ['durationDays', { durationDays: MAX_PLAN_DURATION_DAYS + 1 }],
  ])('refuses %s over its limit on create and update', (field, override) => {
    expect(errors(CreatePlanDto, { ...valid, ...override })).toEqual([field]);
    expect(errors(UpdatePlanDto, override)).toEqual([field]);
  });
});
