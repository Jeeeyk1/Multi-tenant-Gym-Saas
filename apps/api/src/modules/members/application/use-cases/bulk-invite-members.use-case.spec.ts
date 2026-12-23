import { BulkInviteMembersUseCase } from './bulk-invite-members.use-case';
import type { MembersRepository } from '../../infrastructure/persistence/members.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const caller: AuthenticatedUser = {
  sub: 'u1',
  type: 'gym',
  gymId: 'gym-1',
  roles: [],
  permissions: ['members.create'],
};

describe('BulkInviteMembersUseCase', () => {
  const repo = {
    findGymById: jest.fn(),
    bulkCreateMemberWithOutbox: jest.fn(),
    findEmailsOfGymMembers: jest.fn(),
  } as unknown as jest.Mocked<MembersRepository>;
  let useCase: BulkInviteMembersUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new BulkInviteMembersUseCase(repo, { assertCanImportBulk: jest.fn().mockResolvedValue(undefined) } as never);
    repo.findGymById.mockResolvedValue({ id: 'gym-1', name: 'Iron', code: 'IRON' } as never);
    repo.bulkCreateMemberWithOutbox.mockResolvedValue(undefined);
    repo.findEmailsOfGymMembers.mockResolvedValue(new Set());
  });

  it('creates valid rows and skips invalid/duplicate ones', async () => {
    const result = await useCase.execute(
      'gym-1',
      [
        { email: 'a@example.com', fullName: 'A', expiryDate: '2026-12-31' },
        { email: 'bad', fullName: 'B', expiryDate: '2026-12-31' },
        { email: 'c@example.com', fullName: '', expiryDate: '2026-12-31' },
        { email: 'd@example.com', fullName: 'D', expiryDate: 'nope' },
        { email: 'a@example.com', fullName: 'A2', expiryDate: '2026-12-31' }, // dup
      ],
      caller,
    );

    expect(result.created).toBe(1);
    expect(repo.bulkCreateMemberWithOutbox).toHaveBeenCalledTimes(1);
    expect(result.skipped).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ email: 'bad', reason: 'Invalid email' }),
        expect.objectContaining({ email: 'c@example.com', reason: 'Missing name' }),
        expect.objectContaining({ email: 'd@example.com', reason: 'Invalid expiry date' }),
        expect.objectContaining({ email: 'a@example.com', reason: 'Duplicate in request' }),
      ]),
    );
  });

  it('rejects long, malformed emails quickly', async () => {
    const hostile = [
      'a@' + '.'.repeat(100_000) + ' x',
      'a@' + 'a.'.repeat(50_000) + '@',
      'a@' + 'a'.repeat(100_000),
    ];
    const start = Date.now();
    const result = await useCase.execute(
      'gym-1',
      hostile.map((email) => ({ email, fullName: 'X', expiryDate: '2027-01-01' })),
      caller,
    );
    expect(Date.now() - start).toBeLessThan(500);
    expect(result.created).toBe(0);
    expect(result.skipped.map((s) => s.reason)).toEqual(['Invalid email', 'Invalid email', 'Invalid email']);
    expect(repo.findEmailsOfGymMembers).not.toHaveBeenCalled();
  });

  it('skips (does not abort) a row whose create fails, e.g. email taken mid-batch', async () => {
    repo.bulkCreateMemberWithOutbox
      .mockRejectedValueOnce(new Error('unique constraint'))
      .mockResolvedValueOnce(undefined);

    const result = await useCase.execute(
      'gym-1',
      [
        { email: 'taken@example.com', fullName: 'T', expiryDate: '2026-12-31' },
        { email: 'ok@example.com', fullName: 'O', expiryDate: '2026-12-31' },
      ],
      caller,
    );

    expect(result.created).toBe(1);
    expect(result.skipped).toEqual([{ email: 'taken@example.com', reason: 'Could not be invited' }]);
  });

  it("names people already in this gym, and gives everyone else's failure the same generic reason", async () => {
    repo.findEmailsOfGymMembers.mockResolvedValue(new Set(['here@example.com']));
    repo.bulkCreateMemberWithOutbox.mockRejectedValueOnce(new Error('unique constraint'));
    const result = await useCase.execute(
      'gym-1',
      [
        { email: 'here@example.com', fullName: 'Here', expiryDate: '2027-01-01' },
        { email: 'elsewhere@example.com', fullName: 'Else', expiryDate: '2027-01-01' },
      ],
      caller,
    );
    expect(result.skipped).toEqual([
      { email: 'here@example.com', reason: 'Already a member of this gym' },
      { email: 'elsewhere@example.com', reason: 'Could not be invited' },
    ]);
  });
});
