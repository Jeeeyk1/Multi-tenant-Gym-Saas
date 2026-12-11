import * as bcrypt from 'bcrypt';
import { ResetPasswordUseCase } from './reset-password.use-case';
import { TokenInvalidError } from '../../domain/errors/token-invalid.error';
import type { IdentityRepository } from '../../infrastructure/persistence/identity.repository';

jest.mock('bcrypt');

const repo = {
  findResetToken: jest.fn(),
  resetPassword: jest.fn(),
} as unknown as jest.Mocked<IdentityRepository>;

describe('ResetPasswordUseCase', () => {
  const useCase = new ResetPasswordUseCase(repo);

  beforeEach(() => {
    jest.clearAllMocks();
    (bcrypt.hash as jest.Mock).mockResolvedValue('hashed-password');
  });

  it("stores a bcrypt hash for the token's user and uses up that token", async () => {
    repo.findResetToken.mockResolvedValue({ id: 'tok-1', userId: 'user-1' } as never);
    repo.resetPassword.mockResolvedValue(true);

    await expect(useCase.execute('raw-token', 'NewPassword1!')).resolves.toBeUndefined();
    expect(repo.findResetToken).toHaveBeenCalledWith('raw-token');
    expect(bcrypt.hash).toHaveBeenCalledWith('NewPassword1!', 12);
    expect(repo.resetPassword).toHaveBeenCalledWith('user-1', 'hashed-password', 'tok-1');
  });

  it('refuses an unknown, used or expired token without touching the password', async () => {
    repo.findResetToken.mockResolvedValue(null);

    const attempt = useCase.execute('stale-token', 'NewPassword1!');
    await expect(attempt).rejects.toBeInstanceOf(TokenInvalidError);
    await expect(attempt).rejects.toMatchObject({ code: 'TOKEN_INVALID', statusCode: 401 });
    expect(bcrypt.hash).not.toHaveBeenCalled();
    expect(repo.resetPassword).not.toHaveBeenCalled();
  });

  it('refuses a link that a parallel request used first', async () => {
    repo.findResetToken.mockResolvedValue({ id: 'tok-1', userId: 'user-1' } as never);
    repo.resetPassword.mockResolvedValue(false);

    await expect(useCase.execute('raw-token', 'NewPassword1!')).rejects.toBeInstanceOf(TokenInvalidError);
  });
});
