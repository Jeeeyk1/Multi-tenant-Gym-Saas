import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CreateGymClientDto } from './create-gym-client.dto';
import { RejectPaymentDto } from './reject-payment.dto';
import { CreateOrganizationDto } from '../../../organization/presentation/dto/create-organization.dto';
import { UpdateSignupRequestStatusDto } from '../../../leads/presentation/dto/update-signup-request-status.dto';
import { SignupRequestStatus } from '../../../../common/enums';

const check = <T extends object>(dto: new () => T, body: object) => {
  const instance = plainToInstance(dto, body);
  const errors = validateSync(instance, { whitelist: true, forbidNonWhitelisted: true }).map((e) => e.property);
  return { instance, errors };
};

const gymClient = {
  gymName: 'Iron Gym',
  gymCode: 'IRON1',
  ownerEmail: 'owner@iron.test',
  ownerFullName: 'Olga Owner',
  planId: '7f1c2a8e-3b4d-4c5e-8f6a-1b2c3d4e5f60',
};
const organization = { name: 'Iron Org', slug: 'iron-org', ownerEmail: 'owner@iron.test', ownerFullName: 'Olga Owner' };

/** BUG-0156: names of only spaces were saved as blank gyms, organizations and owners. */
describe('admin DTO names are trimmed and refused when blank', () => {
  it.each([
    ['gymName', { gymName: '   ' }],
    ['ownerFullName', { ownerFullName: '   ' }],
    ['ownerFullName', { ownerFullName: ' O ' }],
  ])('invite gym client refuses %s %j', (field, override) => {
    expect(check(CreateGymClientDto, { ...gymClient, ...override }).errors).toEqual([field]);
  });

  it('invite gym client saves the trimmed names', () => {
    const { instance, errors } = check(CreateGymClientDto, { ...gymClient, gymName: '  Iron Gym ', ownerFullName: ' Olga Owner ' });
    expect(errors).toEqual([]);
    expect(instance).toMatchObject({ gymName: 'Iron Gym', ownerFullName: 'Olga Owner' });
  });

  it.each([
    ['name', { name: '   ' }],
    ['name', { name: 'n'.repeat(256) }],
    ['slug', { slug: 's'.repeat(101) }],
    ['ownerFullName', { ownerFullName: '\t ' }],
    ['ownerFullName', { ownerFullName: 'n'.repeat(256) }],
  ])('create organization refuses %s %j', (field, override) => {
    expect(check(CreateOrganizationDto, { ...organization, ...override }).errors).toEqual([field]);
  });

  it('payment reject refuses a reason of only spaces and trims one with text', () => {
    expect(check(RejectPaymentDto, { reason: '   ' }).errors).toEqual(['reason']);
    expect(check(RejectPaymentDto, { reason: ' Wrong reference ' }).instance.reason).toBe('Wrong reference');
  });

  it('lead status trims the note', () => {
    const { instance, errors } = check(UpdateSignupRequestStatusDto, { status: SignupRequestStatus.CONTACTED, notes: ' Called ' });
    expect(errors).toEqual([]);
    expect(instance.notes).toBe('Called');
  });
});
