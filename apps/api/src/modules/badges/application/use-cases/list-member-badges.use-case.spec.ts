import { ListMemberBadgesUseCase } from './list-member-badges.use-case';
import { Permission } from '../../../../common/enums';
import type { BadgesRepository } from '../../infrastructure/persistence/badges.repository';
import type { BadgeRarityService } from '../badge-rarity.service';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const repo = {
  findMemberByUserId: jest.fn(),
  findMemberInGym: jest.fn(),
  listMemberBadges: jest.fn(),
} as unknown as jest.Mocked<BadgesRepository>;
const rarity = { lookup: jest.fn() } as unknown as jest.Mocked<BadgeRarityService>;

const gymUser = (sub: string, permissions: string[] = []): AuthenticatedUser => ({
  sub,
  type: 'gym',
  gymId: 'gym-1',
  roles: [],
  permissions,
});

const badgeRows = [
  { id: 'mb-1', badgeCatalogId: 'cat-1', milestoneBadgeId: null, customBadgeId: null },
  { id: 'mb-2', badgeCatalogId: null, milestoneBadgeId: 'ms-1', customBadgeId: null },
];

describe('ListMemberBadgesUseCase', () => {
  const useCase = new ListMemberBadgesUseCase(repo, rarity);

  beforeEach(() => {
    jest.clearAllMocks();
    repo.findMemberInGym.mockResolvedValue({ id: 'member-1' } as never);
    repo.listMemberBadges.mockResolvedValue(badgeRows as never);
    rarity.lookup.mockResolvedValue(((key: string) => ({ rarity: key.startsWith('milestone') ? 'EPIC' : 'COMMON' })) as never);
  });

  describe('execute (one member)', () => {
    it('gives a member their own badges with rarity', async () => {
      repo.findMemberByUserId.mockResolvedValue({ id: 'member-1' } as never);

      const result = await useCase.execute('gym-1', 'member-1', gymUser('user-1'));

      expect(repo.listMemberBadges).toHaveBeenCalledWith('member-1', 'gym-1');
      expect(rarity.lookup).toHaveBeenCalledWith('gym-1');
      expect(result.map((b) => [b.id, b.rarity])).toEqual([
        ['mb-1', 'COMMON'],
        ['mb-2', 'EPIC'],
      ]);
    });

    it("refuses another member's badges without members.view", async () => {
      repo.findMemberByUserId.mockResolvedValue({ id: 'member-1' } as never);

      await expect(useCase.execute('gym-1', 'member-2', gymUser('user-1'))).rejects.toMatchObject({ code: 'FORBIDDEN' });
      expect(repo.listMemberBadges).not.toHaveBeenCalled();
    });

    it('refuses a caller with no membership here and no members.view', async () => {
      repo.findMemberByUserId.mockResolvedValue(null);

      await expect(useCase.execute('gym-1', 'member-1', gymUser('user-x'))).rejects.toMatchObject({ code: 'FORBIDDEN' });
    });

    it('lets staff with members.view read a member even though staff have no member record', async () => {
      repo.findMemberByUserId.mockResolvedValue(null);

      await expect(
        useCase.execute('gym-1', 'member-1', gymUser('user-staff', [Permission.MEMBERS_VIEW])),
      ).resolves.toHaveLength(2);
      expect(repo.findMemberByUserId).not.toHaveBeenCalled();
      expect(repo.findMemberInGym).toHaveBeenCalledWith('gym-1', 'member-1');
    });

    it("answers not found for another gym's member", async () => {
      repo.findMemberInGym.mockResolvedValue(null);

      await expect(
        useCase.execute('gym-1', 'member-x', gymUser('user-staff', [Permission.MEMBERS_VIEW])),
      ).rejects.toMatchObject({ code: 'MEMBER_NOT_FOUND' });
      expect(repo.listMemberBadges).not.toHaveBeenCalled();
    });

    it('refuses a token for another gym', async () => {
      await expect(useCase.execute('gym-2', 'member-1', gymUser('user-1'))).rejects.toMatchObject({
        code: 'GYM_ACCESS_DENIED',
      });
    });
  });

  describe('executeForSelf', () => {
    it("lists the caller's own badges", async () => {
      repo.findMemberByUserId.mockResolvedValue({ id: 'member-1' } as never);

      await expect(useCase.executeForSelf('gym-1', gymUser('user-1'))).resolves.toHaveLength(2);
      expect(repo.findMemberByUserId).toHaveBeenCalledWith('gym-1', 'user-1');
      expect(repo.listMemberBadges).toHaveBeenCalledWith('member-1', 'gym-1');
    });

    it('answers not found without a membership, and refuses an org token', async () => {
      repo.findMemberByUserId.mockResolvedValue(null);
      await expect(useCase.executeForSelf('gym-1', gymUser('user-x'))).rejects.toMatchObject({ code: 'MEMBER_NOT_FOUND' });

      const owner: AuthenticatedUser = { sub: 'o-1', type: 'org', organizationId: 'org-1', orgRole: 'OWNER' };
      await expect(useCase.executeForSelf('gym-1', owner)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    });
  });
});
