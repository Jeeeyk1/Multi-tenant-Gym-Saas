import { AdminLogoutUseCase } from './admin-logout.use-case';
import type { IdentityRepository } from '../../infrastructure/persistence/identity.repository';

const repo = { endAdminSessions: jest.fn() } as unknown as jest.Mocked<IdentityRepository>;
const admin = { sub: 'admin-1', type: 'system_admin' as const, email: 'a@example.com', sessionVersion: 3 };

describe('AdminLogoutUseCase', () => {
  const useCase = new AdminLogoutUseCase(repo);

  beforeEach(() => jest.clearAllMocks());

  it("raises the admin's session version from the token's", async () => {
    repo.endAdminSessions.mockResolvedValue(true);
    await expect(useCase.execute(admin)).resolves.toBeUndefined();
    expect(repo.endAdminSessions).toHaveBeenCalledWith('admin-1', 3);
  });

  it('is quiet when the session had already ended', async () => {
    repo.endAdminSessions.mockResolvedValue(false);
    await expect(useCase.execute(admin)).resolves.toBeUndefined();
  });
});
