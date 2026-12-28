import { Logger } from '@nestjs/common';
import { CreateGymClientUseCase, type CreateGymClientInput } from './create-gym-client.use-case';
import { BillingCycle } from '../../../../common/enums';
import type { AdminRepository } from '../../infrastructure/persistence/admin.repository';
import type { EmailService } from '../../../../common/email/email.service';
import type { AdminAuditService } from '../../../admin-audit/application/services/admin-audit.service';
import type { AdminActor } from '../../../admin-audit/application/admin-actor';

const record = jest.fn().mockResolvedValue(undefined);
/** Like the real service: the hook writes the entry (built from the change's result when it is a function). */
const audit = {
  record,
  inTransaction: jest.fn((actor: unknown, entry: unknown) => (tx: unknown, result: unknown) =>
    record(actor, typeof entry === 'function' ? entry(result) : entry, tx),
  ),
} as unknown as jest.Mocked<AdminAuditService>;
const actor: AdminActor = { adminId: 'admin-1', ipSubject: '203.0.113.7' };

const repo = {
  findGymByCode: jest.fn(),
  findUserByEmail: jest.fn(),
  findPlanById: jest.fn(),
  findOrgBySlug: jest.fn(),
  createGymClient: jest.fn(),
} as unknown as jest.Mocked<AdminRepository>;
const email = { sendOwnerInvite: jest.fn() } as unknown as jest.Mocked<EmailService>;

const input: CreateGymClientInput = {
  gymName: "Iron Temple's Gym",
  gymCode: 'iron',
  ownerEmail: 'owner@iron.test',
  ownerFullName: 'Olga Owner',
  planId: 'plan-1',
};

describe('CreateGymClientUseCase', () => {
  const useCase = new CreateGymClientUseCase(repo, email, audit);
  let warnSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    repo.findGymByCode.mockResolvedValue(null);
    repo.findUserByEmail.mockResolvedValue(null);
    repo.findPlanById.mockResolvedValue({ id: 'plan-1', isActive: true } as never);
    repo.findOrgBySlug.mockResolvedValue(null);
    repo.createGymClient.mockResolvedValue({ inviteToken: 'raw-invite-token', gymId: 'gym-1', orgId: 'org-1' });
    email.sendOwnerInvite.mockResolvedValue(true);
  });

  afterEach(() => warnSpy.mockRestore());

  it('provisions the gym monthly by default and emails the invite without returning the token', async () => {
    const result = await useCase.execute(input, actor);

    expect(result).toEqual({ gymId: 'gym-1', orgId: 'org-1', emailSent: true });
    expect(JSON.stringify(result)).not.toContain('raw-invite-token');
    expect(repo.createGymClient).toHaveBeenCalledWith(
      expect.objectContaining({
        orgName: "Iron Temple's Gym",
        orgSlug: 'iron-temples-gym',
        gymCode: 'iron',
        billingCycle: BillingCycle.MONTHLY,
        trialDays: undefined,
      }),
      expect.any(Function),
    );
    expect(email.sendOwnerInvite).toHaveBeenCalledWith({
      to: 'owner@iron.test',
      fullName: 'Olga Owner',
      gymName: "Iron Temple's Gym",
      gymCode: 'IRON',
      token: 'raw-invite-token',
    });
  });

  it('writes the audit entry inside the provisioning transaction, with ids and no personal data', async () => {
    await useCase.execute(input, actor);

    const hook = repo.createGymClient.mock.calls[0][1]!;
    const tx = { marker: 'tx' } as never;
    await hook(tx, { gymId: 'gym-1', orgId: 'org-1' });
    expect(audit.record).toHaveBeenCalledWith(
      actor,
      {
        action: 'GYM_CREATED',
        targetType: 'GYM',
        targetId: 'gym-1',
        after: { organizationId: 'org-1', gymCode: 'IRON', planId: 'plan-1', billingCycle: BillingCycle.MONTHLY, trialDays: null },
      },
      tx,
    );
    const entry = JSON.stringify((audit.record as jest.Mock).mock.calls[0][1]);
    expect(entry).not.toContain('owner@iron.test');
    expect(entry).not.toContain('Olga');
  });

  it('passes a trial and yearly billing through', async () => {
    await useCase.execute({ ...input, billingCycle: BillingCycle.YEARLY, trialDays: 14 }, actor);

    expect(repo.createGymClient).toHaveBeenCalledWith(
      expect.objectContaining({ billingCycle: BillingCycle.YEARLY, trialDays: 14 }),
      expect.any(Function),
    );
  });

  it('numbers the organization slug until it is free', async () => {
    repo.findOrgBySlug
      .mockResolvedValueOnce({ id: 'org-a' } as never)
      .mockResolvedValueOnce({ id: 'org-b' } as never)
      .mockResolvedValueOnce(null);

    await useCase.execute(input, actor);

    expect(repo.findOrgBySlug).toHaveBeenNthCalledWith(3, 'iron-temples-gym-2');
    expect(repo.createGymClient).toHaveBeenCalledWith(expect.objectContaining({ orgSlug: 'iron-temples-gym-2' }), expect.any(Function));
  });

  it.each([
    ['- Iron & Steel  Gym -', 'iron-steel-gym'],
    ['!!!', 'iron'],
  ])('makes a clean organization slug from %j', async (gymName, orgSlug) => {
    await useCase.execute({ ...input, gymName }, actor);

    expect(repo.createGymClient).toHaveBeenCalledWith(expect.objectContaining({ orgSlug }), expect.any(Function));
  });

  it('refuses a gym code that is taken', async () => {
    repo.findGymByCode.mockResolvedValue({ id: 'gym-x' } as never);

    await expect(useCase.execute(input, actor)).rejects.toMatchObject({ code: 'GYM_CODE_TAKEN', statusCode: 409 });
    expect(repo.createGymClient).not.toHaveBeenCalled();
  });

  it('refuses an owner email that already has an account', async () => {
    repo.findUserByEmail.mockResolvedValue({ id: 'user-x' } as never);

    await expect(useCase.execute(input, actor)).rejects.toMatchObject({ code: 'EMAIL_TAKEN', statusCode: 409 });
    expect(repo.createGymClient).not.toHaveBeenCalled();
  });

  it('refuses an unknown plan', async () => {
    repo.findPlanById.mockResolvedValue(null);

    await expect(useCase.execute(input, actor)).rejects.toMatchObject({ code: 'PLAN_NOT_FOUND', statusCode: 404 });
    expect(repo.createGymClient).not.toHaveBeenCalled();
  });

  it('refuses a plan that is no longer active', async () => {
    repo.findPlanById.mockResolvedValue({ id: 'plan-1', isActive: false } as never);

    await expect(useCase.execute(input, actor)).rejects.toMatchObject({ code: 'PLAN_NOT_FOUND', statusCode: 404 });
    expect(repo.createGymClient).not.toHaveBeenCalled();
  });

  it('still creates the gym when the email fails, reports it and logs the gym only', async () => {
    email.sendOwnerInvite.mockResolvedValue(false);

    await expect(useCase.execute(input, actor)).resolves.toEqual({ gymId: 'gym-1', orgId: 'org-1', emailSent: false });
    expect(warnSpy).toHaveBeenCalledWith('owner invite email not sent gym=gym-1');
  });
});
