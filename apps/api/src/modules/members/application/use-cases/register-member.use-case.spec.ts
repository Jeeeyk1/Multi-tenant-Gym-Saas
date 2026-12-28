import { RegisterMemberUseCase } from './register-member.use-case';
import type { MembersRepository } from '../../infrastructure/persistence/members.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const mockRepo = {
  findUserByEmail: jest.fn(),
  findPlanById: jest.fn(),
  findGymById: jest.fn(),
  registerMember: jest.fn(),
} as unknown as jest.Mocked<MembersRepository>;

const mockEmail = {
  sendMemberInvite: jest.fn().mockResolvedValue(true),
} as any;

const gymCaller: AuthenticatedUser = {
  type: 'gym',
  sub: 'staff-1',
  gymId: 'gym-1',
  roles: ['FRONT_DESK'],
  permissions: ['members.create', 'members.view'],
};

const orgCaller: AuthenticatedUser = {
  type: 'org',
  sub: 'user-1',
  organizationId: 'org-1',
  orgRole: 'OWNER',
};

const plan = { id: 'plan-1', durationDays: 30 };
const registrationResult = {
  memberId: 'member-1',
  userId: 'user-new',
  membershipNumber: 'MBR-ABCD1234',
  inviteToken: 'tok-abc',
};

describe('RegisterMemberUseCase', () => {
  let useCase: RegisterMemberUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new RegisterMemberUseCase(mockRepo, mockEmail, { assertCanRegister: jest.fn().mockResolvedValue(undefined) } as never);
    mockRepo.findUserByEmail.mockResolvedValue(null);
    mockRepo.findGymById.mockResolvedValue({
      id: 'gym-1',
      name: 'Test Gym',
      code: 'TESTGYM',
      timezone: 'Asia/Manila',
      profile: { logoUrl: 'https://cdn.test/logo.png', primaryColor: '#FF5500' },
    });
    mockRepo.findPlanById.mockResolvedValue(plan as any);
    mockRepo.registerMember.mockResolvedValue(registrationResult);
  });

  it('registers a member with a plan (expiry computed from durationDays)', async () => {
    const result = await useCase.execute(
      'gym-1',
      { email: 'new@test.com', fullName: 'New User', planId: 'plan-1' },
      gymCaller,
    );
    expect(mockRepo.findPlanById).toHaveBeenCalledWith('plan-1', 'gym-1');
    expect(mockRepo.registerMember).toHaveBeenCalledWith(
      expect.objectContaining({ gymId: 'gym-1', planId: 'plan-1', email: 'new@test.com' }),
    );
    expect(result).toEqual({
      memberId: 'member-1',
      userId: 'user-new',
      membershipNumber: 'MBR-ABCD1234',
      emailSent: true,
    });
    expect(result).not.toHaveProperty('inviteToken');
    expect(mockEmail.sendMemberInvite).toHaveBeenCalledWith(
      expect.objectContaining({ gymName: 'Test Gym', gymLogoUrl: 'https://cdn.test/logo.png', gymAccent: '#FF5500' }),
    );
  });

  describe('with an explicit expiryDate (no plan)', () => {
    beforeEach(() => jest.useFakeTimers({ now: new Date('2026-12-15T02:00:00Z') })); // 10:00 Manila
    afterEach(() => jest.useRealTimers());

    it.each(['2026-12-31', '2026-12-15'])('registers the member when it is today or later (%s)', async (expiryDate) => {
      await useCase.execute('gym-1', { email: 'new@test.com', fullName: 'New User', expiryDate }, gymCaller);
      expect(mockRepo.findPlanById).not.toHaveBeenCalled();
      expect(mockRepo.registerMember).toHaveBeenCalledWith(expect.objectContaining({ expiryDate: new Date(expiryDate) }));
    });

    it('refuses an expiry date in the past, so no active member is refused at check-in', async () => {
      await expect(
        useCase.execute('gym-1', { email: 'new@test.com', fullName: 'New User', expiryDate: '2026-12-10' }, gymCaller),
      ).rejects.toMatchObject({ code: 'INVALID_EXPIRY_DATE', statusCode: 422 });
      expect(mockRepo.registerMember).not.toHaveBeenCalled();
      expect(mockEmail.sendMemberInvite).not.toHaveBeenCalled();
    });

    it("refuses yesterday in the gym's timezone, though it is still that date in UTC (server in UTC)", async () => {
      jest.setSystemTime(new Date('2026-12-15T18:00:00Z')); // 02:00 Manila, Dec 16
      await expect(
        useCase.execute('gym-1', { email: 'new@test.com', fullName: 'New User', expiryDate: '2026-12-15' }, gymCaller),
      ).rejects.toMatchObject({ code: 'INVALID_EXPIRY_DATE' });
    });
  });

  it("counts a plan from today in the gym's timezone, not the server's", async () => {
    jest.useFakeTimers({ now: new Date('2026-12-15T23:30:00Z') }); // 07:30 Manila, Dec 16; still Dec 15 in UTC
    try {
      await useCase.execute('gym-1', { email: 'new@test.com', fullName: 'New User', planId: 'plan-1' }, gymCaller);
      expect(mockRepo.registerMember).toHaveBeenCalledWith(
        expect.objectContaining({ expiryDate: new Date('2027-01-15T00:00:00Z') }), // Dec 16 + 30 days
      );
    } finally {
      jest.useRealTimers();
    }
  });

  it('throws ConflictError when email is already taken', async () => {
    mockRepo.findUserByEmail.mockResolvedValue({ id: 'existing-user' } as any);
    await expect(
      useCase.execute('gym-1', { email: 'taken@test.com', fullName: 'User', planId: 'plan-1' }, gymCaller),
    ).rejects.toMatchObject({ code: 'EMAIL_TAKEN' });
  });

  it('throws NotFoundError when plan does not exist or belongs to another gym', async () => {
    mockRepo.findPlanById.mockResolvedValue(null);
    await expect(
      useCase.execute('gym-1', { email: 'new@test.com', fullName: 'User', planId: 'plan-99' }, gymCaller),
    ).rejects.toMatchObject({ code: 'PLAN_NOT_FOUND' });
  });

  it('throws ForbiddenError when neither planId nor expiryDate is provided', async () => {
    await expect(
      useCase.execute('gym-1', { email: 'new@test.com', fullName: 'User' }, gymCaller),
    ).rejects.toMatchObject({ code: 'MISSING_EXPIRY' });
  });

  it('throws ForbiddenError when gym-level caller targets another gym', async () => {
    await expect(
      useCase.execute('gym-2', { email: 'new@test.com', fullName: 'User', planId: 'plan-1' }, gymCaller),
    ).rejects.toMatchObject({ code: 'GYM_ACCESS_DENIED' });
  });

  it('throws ForbiddenError when caller lacks members.create permission', async () => {
    const limited: AuthenticatedUser = { ...gymCaller, permissions: ['members.view'] };
    await expect(
      useCase.execute('gym-1', { email: 'new@test.com', fullName: 'User', planId: 'plan-1' }, limited),
    ).rejects.toMatchObject({ code: 'PERMISSION_DENIED' });
  });

  it('allows org-level caller to register a member', async () => {
    await useCase.execute(
      'gym-1',
      { email: 'new@test.com', fullName: 'New User', planId: 'plan-1' },
      orgCaller,
    );
    expect(mockRepo.registerMember).toHaveBeenCalled();
  });
});
