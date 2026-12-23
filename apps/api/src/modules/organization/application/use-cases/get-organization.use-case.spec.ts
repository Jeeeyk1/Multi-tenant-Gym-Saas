import { GetOrganizationUseCase } from './get-organization.use-case';
import { NotFoundError } from '../../../../common/errors';
import type { OrganizationRepository } from '../../infrastructure/persistence/organization.repository';
import type { GymAuthUser, OrgAuthUser, SystemAdminAuthUser } from '../../../../common/types/auth.types';

const org = { id: 'org-1', name: 'Fitlife PH', slug: 'fitlife', status: 'ACTIVE', createdAt: new Date(), _count: { gyms: 2 } };

const mockRepo = {
  findBySlug: jest.fn(),
  findById: jest.fn(),
  findUserByEmail: jest.fn(),
  createWithOwner: jest.fn(),
};

const orgCaller = (organizationId: string): OrgAuthUser => ({ sub: 'u-1', type: 'org', organizationId, orgRole: 'OWNER' });
const gymCaller: GymAuthUser = { sub: 'u-2', type: 'gym', gymId: 'gym-1', roles: ['OWNER'], permissions: [] };
const adminCaller: SystemAdminAuthUser = { sub: 'admin-1', type: 'system_admin', email: 'admin@example.com', sessionVersion: 0 };

describe('GetOrganizationUseCase', () => {
  let useCase: GetOrganizationUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    mockRepo.findBySlug.mockResolvedValue(org);
    useCase = new GetOrganizationUseCase(mockRepo as unknown as OrganizationRepository);
  });

  it('returns the organization to an org token of that organization', async () => {
    await expect(useCase.execute('fitlife', orgCaller('org-1'))).resolves.toEqual(org);
  });

  it('returns 404 to any other token shape (e.g. a system admin payload)', async () => {
    await expect(useCase.execute('fitlife', adminCaller as never)).rejects.toThrow(NotFoundError);
  });

  it('returns 404 to an org token of another organization', async () => {
    await expect(useCase.execute('fitlife', orgCaller('org-2'))).rejects.toThrow(NotFoundError);
  });

  it('returns 404 to a gym token without looking the slug up', async () => {
    await expect(useCase.execute('fitlife', gymCaller)).rejects.toThrow(NotFoundError);
    expect(mockRepo.findBySlug).not.toHaveBeenCalled();
  });

  it('returns 404 for an unknown slug', async () => {
    mockRepo.findBySlug.mockResolvedValue(null);
    await expect(useCase.execute('nope', orgCaller('org-1'))).rejects.toThrow(NotFoundError);
  });
});

describe('GetOrganizationUseCase.executeForCaller (GET /organizations/me)', () => {
  let useCase: GetOrganizationUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    mockRepo.findById.mockResolvedValue(org);
    useCase = new GetOrganizationUseCase(mockRepo as unknown as OrganizationRepository);
  });

  it("returns the org token's own organization, looked up by the id in the token", async () => {
    await expect(useCase.executeForCaller(orgCaller('org-1'))).resolves.toEqual(org);
    expect(mockRepo.findById).toHaveBeenCalledWith('org-1');
  });

  it('returns 404 to a gym token without a lookup', async () => {
    await expect(useCase.executeForCaller(gymCaller)).rejects.toThrow(NotFoundError);
    expect(mockRepo.findById).not.toHaveBeenCalled();
  });

  it('returns 404 when the organization no longer exists', async () => {
    mockRepo.findById.mockResolvedValue(null);
    await expect(useCase.executeForCaller(orgCaller('org-1'))).rejects.toThrow(NotFoundError);
  });
});
