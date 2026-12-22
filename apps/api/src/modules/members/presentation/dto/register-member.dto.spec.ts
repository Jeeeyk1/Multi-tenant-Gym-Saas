import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { RegisterMemberDto } from './register-member.dto';

const errors = (body: object) =>
  validateSync(plainToInstance(RegisterMemberDto, body), { whitelist: true, forbidNonWhitelisted: true }).map(
    (e) => e.property,
  );

const valid = { email: 'ana@example.com', fullName: 'Ana Cruz', expiryDate: '2027-01-31' };

describe('RegisterMemberDto limits', () => {
  it('accepts a 100-character name and a 20-character phone', () => {
    expect(errors({ ...valid, fullName: 'n'.repeat(100), phone: '1'.repeat(20) })).toEqual([]);
  });

  it('refuses a longer name or phone', () => {
    expect(errors({ ...valid, fullName: 'n'.repeat(303) })).toEqual(['fullName']);
    expect(errors({ ...valid, phone: '1'.repeat(21) })).toEqual(['phone']);
  });

  it('accepts a phone in a local or international format and refuses letters (BUG-0148)', () => {
    expect(errors({ ...valid, phone: '+63 917 123 4567' })).toEqual([]);
    expect(errors({ ...valid, phone: '(02) 8123-4567' })).toEqual([]);
    expect(errors({ ...valid, phone: 'abcdef' })).toEqual(['phone']);
  });
});
