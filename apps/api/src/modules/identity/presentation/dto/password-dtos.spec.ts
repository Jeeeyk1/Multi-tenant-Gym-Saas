import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ActivateAccountDto } from './activate-account.dto';
import { ResetPasswordDto } from './reset-password.dto';
import { PASSWORD_MAX_LENGTH } from './password-rules';
import { AcceptStaffInvitationDto } from '../../../staff/presentation/dto/staff-invitation-token.dto';

describe.each([
  ['ActivateAccountDto', ActivateAccountDto, 'abc'],
  ['ResetPasswordDto', ResetPasswordDto, 'abc'],
  ['AcceptStaffInvitationDto', AcceptStaffInvitationDto, 'a'.repeat(64)],
] as const)('%s password', (_name, Dto, token) => {
  const errorsFor = async (password: string) =>
    (await validate(plainToInstance(Dto, { token, password }))).map((e) => e.property);

  it(`accepts 8 to ${PASSWORD_MAX_LENGTH} characters`, async () => {
    expect(await errorsFor('k7#pLm2q')).toEqual([]);
    expect(await errorsFor('k7#pLm2q'.repeat(PASSWORD_MAX_LENGTH / 8))).toEqual([]);
  });

  it('refuses shorter and longer passwords', async () => {
    expect(await errorsFor('k7#pLm2')).toEqual(['password']);
    expect(await errorsFor('k7#pLm2q'.repeat(PASSWORD_MAX_LENGTH / 8) + 'x')).toEqual(['password']);
  });

  it('refuses a password over 72 bytes even when it is 72 characters or fewer (bcrypt would cut it)', async () => {
    expect(await errorsFor('é'.repeat(36))).toEqual([]);
    expect(await errorsFor('é'.repeat(37))).toEqual(['password']);
    expect(await errorsFor('🏋️'.repeat(12) + 'k7#pLm2q')).toEqual(['password']);
  });

  it('refuses a common password, whatever its case', async () => {
    expect(await errorsFor('password1')).toEqual(['password']);
    expect(await errorsFor('PassWord1')).toEqual(['password']);
    expect(await errorsFor('qwertyuiop')).toEqual(['password']);
  });
});
