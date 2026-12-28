import { computeNewExpiry, RenewMembershipUseCase } from './renew-membership.use-case';
import type { RenewalsRepository } from '../../infrastructure/persistence/renewals.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const mockRepo = {
  findMemberForRenewal: jest.fn(),
  findMemberByUserId: jest.fn(),
  findPlanById: jest.fn(),
  processRenewal: jest.fn(),
  listRenewals: jest.fn(),
  listGymRenewals: jest.fn(),
} as unknown as jest.Mocked<RenewalsRepository>;

const staffCaller: AuthenticatedUser = {
  type: 'gym',
  sub: 'staff-1',
  gymId: 'gym-1',
  roles: ['FRONT_DESK'],
  permissions: ['members.renew', 'members.view'],
};

const plan = { id: 'plan-1', durationDays: 30 };

const expiredMember = {
  id: 'member-1',
  status: 'EXPIRED',
  expiryDate: new Date('2025-01-01'),
  membershipPlanId: 'plan-1',
  gym: { timezone: 'Asia/Manila' },
};

const activeMember = {
  id: 'member-1',
  status: 'ACTIVE',
  expiryDate: new Date('2099-06-30'),
  membershipPlanId: 'plan-1',
  gym: { timezone: 'Asia/Manila' },
};

const renewalResult = {
  id: 'renewal-1',
  previousExpiry: expiredMember.expiryDate,
  newExpiry: new Date(),
  amountPaid: 1500,
  paymentMethod: 'CASH',
  renewedAt: new Date(),
};

describe('RenewMembershipUseCase', () => {
  let useCase: RenewMembershipUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new RenewMembershipUseCase(mockRepo);
    mockRepo.findMemberForRenewal.mockResolvedValue(expiredMember as any);
    mockRepo.findPlanById.mockResolvedValue(plan as any);
    mockRepo.processRenewal.mockResolvedValue(renewalResult as any);
  });

  it('renews an expired member using the provided planId', async () => {
    await useCase.execute('gym-1', 'member-1', { planId: 'plan-1', amountPaid: 1500 }, staffCaller);
    expect(mockRepo.findPlanById).toHaveBeenCalledWith('plan-1', 'gym-1');
    expect(mockRepo.processRenewal).toHaveBeenCalledWith(
      expect.objectContaining({ memberId: 'member-1', amountPaid: 1500, renewedBy: 'staff-1' }),
    );
  });

  it('answers 409 when another renewal of the member landed first', async () => {
    mockRepo.processRenewal.mockResolvedValue(null);
    await expect(
      useCase.execute('gym-1', 'member-1', { planId: 'plan-1', amountPaid: 1500 }, staffCaller),
    ).rejects.toMatchObject({ code: 'RENEWAL_CONFLICT', statusCode: 409 });
    expect(mockRepo.processRenewal).toHaveBeenCalledWith(
      expect.objectContaining({ previousStatus: expiredMember.status, previousExpiry: expiredMember.expiryDate }),
    );
  });

  it('renews using the member existing plan when no planId is provided', async () => {
    await useCase.execute('gym-1', 'member-1', { amountPaid: 1500 }, staffCaller);
    expect(mockRepo.findPlanById).toHaveBeenCalledWith('plan-1', 'gym-1');
    expect(mockRepo.processRenewal).toHaveBeenCalled();
  });

  it('extends expiry from current expiryDate when member is still ACTIVE', async () => {
    mockRepo.findMemberForRenewal.mockResolvedValue(activeMember as any);
    await useCase.execute('gym-1', 'member-1', { amountPaid: 1500 }, staffCaller);

    const call = mockRepo.processRenewal.mock.calls[0][0];
    // new expiry must be after current expiry (2099-06-30 + 30 days)
    expect(call.newExpiry > activeMember.expiryDate).toBe(true);
  });

  it('resets expiry from today when member is EXPIRED', async () => {
    await useCase.execute('gym-1', 'member-1', { amountPaid: 1500 }, staffCaller);

    const call = mockRepo.processRenewal.mock.calls[0][0];
    // new expiry must be approximately today + 30 days (not 2025-01-01 + 30)
    const approxExpected = new Date();
    approxExpected.setDate(approxExpected.getDate() + 30);
    // within 1 day tolerance
    const diff = Math.abs(call.newExpiry.getTime() - approxExpected.getTime());
    expect(diff).toBeLessThan(24 * 60 * 60 * 1000);
  });

  it('throws NotFoundError when member not found', async () => {
    mockRepo.findMemberForRenewal.mockResolvedValue(null);
    await expect(
      useCase.execute('gym-1', 'member-99', { amountPaid: 1500 }, staffCaller),
    ).rejects.toMatchObject({ code: 'MEMBER_NOT_FOUND' });
  });

  it('throws NotFoundError when plan is not found or inactive', async () => {
    mockRepo.findPlanById.mockResolvedValue(null);
    await expect(
      useCase.execute('gym-1', 'member-1', { planId: 'bad-plan', amountPaid: 1500 }, staffCaller),
    ).rejects.toMatchObject({ code: 'PLAN_NOT_FOUND' });
  });

  it('throws ForbiddenError when caller lacks members.renew permission', async () => {
    const limited: AuthenticatedUser = { ...staffCaller, permissions: ['members.view'] };
    await expect(
      useCase.execute('gym-1', 'member-1', { amountPaid: 1500 }, limited),
    ).rejects.toMatchObject({ code: 'PERMISSION_DENIED' });
  });

  it('throws ForbiddenError when gym-level caller targets another gym', async () => {
    await expect(
      useCase.execute('gym-2', 'member-1', { amountPaid: 1500 }, staffCaller),
    ).rejects.toMatchObject({ code: 'GYM_ACCESS_DENIED' });
  });

  it('refuses a member who deleted their account', async () => {
    mockRepo.findMemberForRenewal.mockResolvedValue({ ...expiredMember, status: 'DELETED' } as never);
    await expect(useCase.execute('gym-1', 'member-1', { planId: 'plan-1', amountPaid: 500 }, staffCaller)).rejects.toMatchObject({
      code: 'MEMBER_DELETED',
    });
    expect(mockRepo.processRenewal).not.toHaveBeenCalled();
  });
});

describe('computeNewExpiry (server in UTC, gym in Asia/Manila)', () => {
  const MANILA = 'Asia/Manila';
  const date = (iso: string) => new Date(`${iso}T00:00:00Z`);
  // 03:00 Manila on Dec 23 is still Dec 22 in UTC.
  const earlyMorningAfterExpiry = new Date('2026-12-22T19:00:00Z');

  it('extends from the expiry date on the expiry day itself', () => {
    const onExpiryDay = new Date('2026-12-22T15:00:00Z'); // 23:00 Manila, Dec 22
    expect(computeNewExpiry({ status: 'ACTIVE', expiryDate: date('2026-12-22') }, 30, MANILA, onExpiryDay))
      .toEqual(date('2027-01-21'));
  });

  it("starts from the gym's today once the expiry day is over, even if the job hasn't marked it EXPIRED", () => {
    expect(computeNewExpiry({ status: 'ACTIVE', expiryDate: date('2026-12-22') }, 30, MANILA, earlyMorningAfterExpiry))
      .toEqual(date('2027-01-22'));
  });

  it("starts an EXPIRED membership from the gym's today, not the UTC date", () => {
    expect(computeNewExpiry({ status: 'EXPIRED', expiryDate: date('2026-11-01') }, 30, MANILA, earlyMorningAfterExpiry))
      .toEqual(date('2027-01-22'));
  });
});
