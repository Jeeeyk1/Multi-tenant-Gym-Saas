import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ActivateAccountDto } from './activate-account.dto';
import { ResetPasswordDto } from './reset-password.dto';
import { PASSWORD_MAX_LENGTH } from './password-rules';

describe.each([
  ['ActivateAccountDto', ActivateAccountDto],
  ['ResetPasswordDto', ResetPasswordDto],
])('%s password', (_name, Dto) => {
  const errorsFor = async (password: string) =>
    (await validate(plainToInstance(Dto, { token: 'abc', password }))).map((e) => e.property);

  it(`accepts 8 to ${PASSWORD_MAX_LENGTH} characters`, async () => {
    expect(await errorsFor('a'.repeat(8))).toEqual([]);
    expect(await errorsFor('a'.repeat(PASSWORD_MAX_LENGTH))).toEqual([]);
  });

  it('refuses shorter and longer passwords', async () => {
    expect(await errorsFor('a'.repeat(7))).toEqual(['password']);
    expect(await errorsFor('a'.repeat(PASSWORD_MAX_LENGTH + 1))).toEqual(['password']);
  });
});
