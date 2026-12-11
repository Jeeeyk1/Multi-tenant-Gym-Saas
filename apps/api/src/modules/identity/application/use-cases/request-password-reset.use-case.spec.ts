import { RequestPasswordResetUseCase } from './request-password-reset.use-case';
import type { IdentityRepository } from '../../infrastructure/persistence/identity.repository';
import type { EmailService } from '../../../../common/email/email.service';

const repo = {
  findUserByEmail: jest.fn(),
  createPasswordResetToken: jest.fn(),
} as unknown as jest.Mocked<IdentityRepository>;
const email = { sendPasswordReset: jest.fn() } as unknown as jest.Mocked<EmailService>;

const user = { id: 'user-1', email: 'ana@gym.test', fullName: 'Ana', emailVerifiedAt: new Date('2026-01-01') };

describe('RequestPasswordResetUseCase', () => {
  const useCase = new RequestPasswordResetUseCase(repo, email);

  beforeEach(() => {
    jest.clearAllMocks();
    repo.createPasswordResetToken.mockResolvedValue('raw-reset-token');
    email.sendPasswordReset.mockResolvedValue(true as never);
  });

  it('emails a reset link to an activated account and returns nothing', async () => {
    repo.findUserByEmail.mockResolvedValue(user as never);

    await expect(useCase.execute('ana@gym.test')).resolves.toBeUndefined();
    expect(repo.createPasswordResetToken).toHaveBeenCalledWith('user-1');
    expect(email.sendPasswordReset).toHaveBeenCalledWith({ to: 'ana@gym.test', fullName: 'Ana', token: 'raw-reset-token' });
  });

  it('answers the same way for an unknown email, without creating a token or sending anything', async () => {
    repo.findUserByEmail.mockResolvedValue(null);

    await expect(useCase.execute('nobody@gym.test')).resolves.toBeUndefined();
    expect(repo.createPasswordResetToken).not.toHaveBeenCalled();
    expect(email.sendPasswordReset).not.toHaveBeenCalled();
  });

  it('does not send a reset to an account that was never activated (the invite link is the way in)', async () => {
    repo.findUserByEmail.mockResolvedValue({ ...user, emailVerifiedAt: null } as never);

    await expect(useCase.execute('ana@gym.test')).resolves.toBeUndefined();
    expect(repo.createPasswordResetToken).not.toHaveBeenCalled();
    expect(email.sendPasswordReset).not.toHaveBeenCalled();
  });
});
