import type { ConfigService } from '@nestjs/config';
import { aiClientOptions, DEFAULT_AI_TIMEOUT_MS } from './ai-client-options';

const config = (value?: number) => ({ get: jest.fn().mockReturnValue(value) }) as unknown as ConfigService;

describe('aiClientOptions', () => {
  it('always turns SDK retries off and uses the configured timeout', () => {
    expect(aiClientOptions(config(15_000))).toEqual({ timeout: 15_000, maxRetries: 0 });
  });

  it('falls back to the default timeout', () => {
    expect(aiClientOptions(config(undefined))).toEqual({ timeout: DEFAULT_AI_TIMEOUT_MS, maxRetries: 0 });
  });
});
