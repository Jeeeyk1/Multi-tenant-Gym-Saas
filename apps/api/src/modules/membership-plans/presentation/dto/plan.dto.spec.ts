import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CreatePlanDto } from './create-plan.dto';
import { UpdatePlanDto } from './update-plan.dto';
import { MAX_PLAN_DURATION_DAYS, MAX_PLAN_PRICE } from '../../domain/plan-limits';
import { PlanType } from '../../../../common/enums';

const errors = (dto: new () => object, body: object) =>
  validateSync(plainToInstance(dto, body), { whitelist: true, forbidNonWhitelisted: true }).map((e) => e.property);

const valid = { name: 'Monthly', type: PlanType.MONTHLY, price: 1500, durationDays: 30 };

describe('plan DTO limits', () => {
  it('accepts a plan at every limit', () => {
    const atLimits = {
      name: 'n'.repeat(100),
      type: PlanType.CUSTOM,
      description: 'd'.repeat(2000),
      price: MAX_PLAN_PRICE,
      durationDays: MAX_PLAN_DURATION_DAYS,
    };
    expect(errors(CreatePlanDto, atLimits)).toEqual([]);
    expect(errors(UpdatePlanDto, atLimits)).toEqual([]);
  });

  it.each([
    ['name', { name: 'n'.repeat(101) }],
    ['description', { description: 'd'.repeat(2001) }],
    ['price', { price: 99_999_999_999 }],
    ['durationDays', { durationDays: 99_999_999 }],
    ['durationDays', { durationDays: MAX_PLAN_DURATION_DAYS + 1 }],
  ])('refuses %s over its limit on create and update', (field, override) => {
    expect(errors(CreatePlanDto, { ...valid, ...override })).toEqual([field]);
    expect(errors(UpdatePlanDto, override)).toEqual([field]);
  });

  it.each(Object.values(PlanType))('accepts the %s type on create and update', (type) => {
    expect(errors(CreatePlanDto, { ...valid, type })).toEqual([]);
    expect(errors(UpdatePlanDto, { type })).toEqual([]);
  });

  // The table's check constraint allows only PlanType; anything else used to reach it and answer 500.
  it.each(['Quarterly promo', 'monthly', ''])('refuses the type %p on create and update', (type) => {
    expect(errors(CreatePlanDto, { ...valid, type })).toEqual(['type']);
    expect(errors(UpdatePlanDto, { type })).toEqual(['type']);
  });

  it('requires a type on create', () => {
    expect(errors(CreatePlanDto, { name: valid.name, price: valid.price, durationDays: valid.durationDays })).toEqual(['type']);
  });

  // These columns are NOT NULL: a null used to pass @IsOptional and fail in the database as a 500.
  it.each(['name', 'type', 'price', 'durationDays', 'isActive'])('refuses a null %s on update', (field) => {
    expect(errors(UpdatePlanDto, { [field]: null })).toEqual([field]);
  });

  it('leaves out fields that are not sent, and lets an update clear the description', () => {
    expect(errors(UpdatePlanDto, {})).toEqual([]);
    expect(errors(UpdatePlanDto, { description: null })).toEqual([]);
  });
});
