import { LandingChatUseCase, pricingSection } from './landing-chat.use-case';
import type { AiProviderPort } from '../../../../common/adapters/ai/ai-provider.port';
import type { RateLimiterService } from '../../../../common/rate-limiter/rate-limiter.service';
import type { ListPublicPlansUseCase } from './list-public-plans.use-case';

const standard = {
  name: 'Standard',
  description: 'For established neighborhood gyms.',
  priceMonthly: '3999',
  priceYearly: '39990',
  memberLimit: 200,
};

describe('pricingSection', () => {
  it('lists each plan with monthly and yearly prices and the member limit', () => {
    const text = pricingSection([standard]);
    expect(text).toContain('- Standard: ₱3,999/month, or ₱39,990/year, up to 200 active members');
    expect(text).toContain('every plan includes every feature');
  });

  it('tells Maya pricing is unavailable when there are no plans', () => {
    expect(pricingSection([])).toContain('Pricing is not available right now');
  });
});

describe('LandingChatUseCase', () => {
  const ai = { chat: jest.fn() } as unknown as jest.Mocked<AiProviderPort>;
  const rateLimiter = { hit: jest.fn() } as unknown as jest.Mocked<RateLimiterService>;
  const plans = { execute: jest.fn() } as unknown as jest.Mocked<ListPublicPlansUseCase>;
  let useCase: LandingChatUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new LandingChatUseCase(ai, rateLimiter, plans);
    rateLimiter.hit.mockResolvedValue(true);
    ai.chat.mockResolvedValue({ text: ' Hi! ' } as never);
  });

  it('answers as FitOps with the live plans in the prompt', async () => {
    plans.execute.mockResolvedValue([standard] as never);
    await expect(useCase.execute('How much?', [], '1.2.3.4')).resolves.toBe('Hi!');
    const prompt = ai.chat.mock.calls[0][0];
    expect(prompt).toContain('FitOps');
    expect(prompt).not.toContain('LiftHub');
    expect(prompt).toContain('₱3,999/month');
  });

  it('quotes only the plans the landing page shows, not hardcoded ones', async () => {
    plans.execute.mockResolvedValue([
      { name: 'Solo', description: null, priceMonthly: '1499', priceYearly: null, memberLimit: 40 },
    ] as never);
    await useCase.execute('What plans do you have?', [], '1.2.3.4');
    const prompt = ai.chat.mock.calls[0][0];
    expect(prompt).toContain('- Solo: ₱1,499/month, up to 40 active members');
    expect(prompt).not.toMatch(/\b(Starter|Standard|Pro)\b/);
  });

  it('still answers when the plans cannot be loaded', async () => {
    plans.execute.mockRejectedValue(new Error('db down'));
    await useCase.execute('How much?', [], '1.2.3.4');
    expect(ai.chat.mock.calls[0][0]).toContain('Pricing is not available right now');
  });

  it('rejects with 429 once the IP is rate-limited', async () => {
    rateLimiter.hit.mockResolvedValue(false);
    await expect(useCase.execute('Hi', [], '1.2.3.4')).rejects.toMatchObject({ statusCode: 429 });
    expect(ai.chat).not.toHaveBeenCalled();
  });
});
