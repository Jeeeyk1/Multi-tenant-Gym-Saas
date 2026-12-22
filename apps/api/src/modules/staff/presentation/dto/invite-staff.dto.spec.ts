import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { InviteStaffDto } from './invite-staff.dto';

const errors = (body: object) =>
  validateSync(plainToInstance(InviteStaffDto, body), { whitelist: true, forbidNonWhitelisted: true }).map(
    (e) => e.property,
  );

const valid = { email: 'coach@example.com', fullName: 'Coach Ana' };

describe('InviteStaffDto phone', () => {
  it('is optional and accepts a phone number', () => {
    expect(errors(valid)).toEqual([]);
    expect(errors({ ...valid, phone: '+63 917 123 4567' })).toEqual([]);
  });

  it('refuses letters and more than 20 characters', () => {
    expect(errors({ ...valid, phone: 'abcdef' })).toEqual(['phone']);
    expect(errors({ ...valid, phone: '1'.repeat(21) })).toEqual(['phone']);
  });
});
