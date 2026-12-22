import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CreatePlanDto } from './create-plan.dto';
import { UpdatePlanDto } from './update-plan.dto';
import {
  SAAS_PLAN_DESCRIPTION_MAX_LENGTH,
  SAAS_PLAN_FEATURE_MAX_LENGTH,
  SAAS_PLAN_MAX_FEATURES,
  SAAS_PLAN_MAX_MEMBER_LIMIT,
  SAAS_PLAN_MAX_PRICE,
  SAAS_PLAN_MAX_SORT_ORDER,
  SAAS_PLAN_NAME_MAX_LENGTH,
} from '../../domain/saas-plan-limits';

const errors = (dto: new () => object, body: object) =>
  validateSync(plainToInstance(dto, body), { whitelist: true, forbidNonWhitelisted: true }).map((e) => e.property);

const valid = { name: 'Standard', priceMonthly: 3499, features: ['Member app'] };

/** BUG-0160: a blank or 5000-character name was saved, and a large price or sort order answered 500. */
describe('subscription plan DTO limits', () => {
  it('accepts a plan at every limit', () => {
    const atLimits = {
      name: 'n'.repeat(SAAS_PLAN_NAME_MAX_LENGTH),
      description: 'd'.repeat(SAAS_PLAN_DESCRIPTION_MAX_LENGTH),
      priceMonthly: SAAS_PLAN_MAX_PRICE,
      priceYearly: SAAS_PLAN_MAX_PRICE,
      memberLimit: SAAS_PLAN_MAX_MEMBER_LIMIT,
      features: Array.from({ length: SAAS_PLAN_MAX_FEATURES }, () => 'f'.repeat(SAAS_PLAN_FEATURE_MAX_LENGTH)),
      sortOrder: SAAS_PLAN_MAX_SORT_ORDER,
    };
    expect(errors(CreatePlanDto, atLimits)).toEqual([]);
    expect(errors(UpdatePlanDto, atLimits)).toEqual([]);
  });

  it.each([
    ['name', { name: '' }],
    ['name', { name: '   ' }],
    ['name', { name: 'n'.repeat(5000) }],
    ['description', { description: 'd'.repeat(SAAS_PLAN_DESCRIPTION_MAX_LENGTH + 1) }],
    ['priceMonthly', { priceMonthly: 1_000_000_000 }],
    ['priceMonthly', { priceMonthly: 10.005 }],
    ['priceYearly', { priceYearly: 1e12 }],
    ['memberLimit', { memberLimit: 1e12 }],
    ['features', { features: ['  '] }],
    ['features', { features: ['f'.repeat(SAAS_PLAN_FEATURE_MAX_LENGTH + 1)] }],
    ['features', { features: Array.from({ length: SAAS_PLAN_MAX_FEATURES + 1 }, () => 'f') }],
    ['sortOrder', { sortOrder: 1e12 }],
    ['sortOrder', { sortOrder: 1.5 }],
    ['sortOrder', { sortOrder: -1 }],
  ])('refuses %s %j on create and update', (field, override) => {
    expect(errors(CreatePlanDto, { ...valid, ...override })).toEqual([field]);
    expect(errors(UpdatePlanDto, override)).toEqual([field]);
  });

  it('trims the name and features', () => {
    const dto = plainToInstance(CreatePlanDto, { ...valid, name: ' Standard ', features: [' Member app '] });
    expect(dto).toMatchObject({ name: 'Standard', features: ['Member app'] });
  });
});
