import { validateSync, IsOptional, IsString } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { IsPhoneNumber } from './phone-number';

class PhoneDto {
  @IsOptional()
  @IsString()
  @IsPhoneNumber()
  phone?: string;
}

const messages = (phone: unknown) =>
  validateSync(plainToInstance(PhoneDto, { phone })).flatMap((e) => Object.values(e.constraints ?? {}));

describe('IsPhoneNumber', () => {
  it.each(['+63 917 123 4567', '(02) 8123-4567', '09171234567', '+1-555-0100', '1'.repeat(20)])('accepts %s', (phone) => {
    expect(messages(phone)).toEqual([]);
  });

  it('leaves an optional phone optional', () => {
    expect(messages(undefined)).toEqual([]);
  });

  it.each(['abcdef', '0917 123 x', '++63917', '63+917', '0917\n123', '+0917;DROP'])('refuses %j with a clear message', (phone) => {
    expect(messages(phone)).toEqual(['phone may contain only digits, spaces, dashes, brackets and a leading +']);
  });

  it('refuses more than 20 characters', () => {
    expect(messages('1'.repeat(21))).toEqual(['phone must be shorter than or equal to 20 characters']);
  });
});
