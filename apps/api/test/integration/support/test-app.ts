import type { INestApplication } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../../src/app.module';
import { configureApp } from '../../../src/configure-app';
import { EmailService } from '../../../src/common/email/email.service';
import { PrismaService } from '../../../src/common/prisma/prisma.service';
import { RedisService } from '../../../src/common/redis/redis.service';
import { STORAGE_PORT } from '../../../src/common/adapters/storage/storage.port';
import { CloudinaryAdapter } from '../../../src/common/adapters/storage/cloudinary.adapter';
import { AI_PROVIDER_PORT } from '../../../src/common/adapters/ai/ai-provider.port';
import { VISION_PROVIDER_PORT } from '../../../src/common/adapters/ai/vision-provider.port';
import { LLM_PORT } from '../../../src/modules/ai-insights/application/ports/llm.port';
import { BadgeNotifier } from '../../../src/modules/badges/application/badge-notifier';
import {
  FakeBadgeNotifier,
  FakeEmailService,
  FakeStorage,
  fakeAiProvider,
  fakeLlm,
  fakeVisionProvider,
} from './fakes';

export interface TestApp {
  app: INestApplication;
  prisma: PrismaService;
  redis: RedisService;
  email: FakeEmailService;
  storage: FakeStorage;
  push: FakeBadgeNotifier;
  close(): Promise<void>;
}

/**
 * Boots the real AppModule with the same HTTP setup as main.ts (configureApp). Email, storage, AI
 * providers and push are fakes, and outbound HTTP is refused, so a test can never reach a real service.
 * Scheduled jobs are stopped so they don't run in the middle of a test. `listen` opens a port (chat socket tests).
 */
export async function createTestApp(options: { listen?: boolean } = {}): Promise<TestApp> {
  blockOutboundFetch();
  const email = new FakeEmailService();
  const storage = new FakeStorage();
  const push = new FakeBadgeNotifier();

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(EmailService).useValue(email)
    .overrideProvider(STORAGE_PORT).useValue(storage)
    .overrideProvider(CloudinaryAdapter).useValue(storage)
    .overrideProvider(AI_PROVIDER_PORT).useValue(fakeAiProvider)
    .overrideProvider(VISION_PROVIDER_PORT).useValue(fakeVisionProvider)
    .overrideProvider(LLM_PORT).useValue(fakeLlm)
    .overrideProvider(BadgeNotifier).useValue(push)
    .compile();

  const logLevels = (process.env.INT_LOG_LEVELS ?? 'error').split(',') as ('error' | 'warn' | 'log')[];
  const app = moduleRef.createNestApplication({ logger: logLevels });
  configureApp(app);
  // Socket tests need a real port; HTTP-only tests call the server in-process.
  if (options.listen) await app.listen(0, '127.0.0.1');
  else await app.init();

  const scheduler = app.get(SchedulerRegistry);
  for (const job of scheduler.getCronJobs().values()) job.stop();

  return {
    app,
    prisma: app.get(PrismaService),
    redis: app.get(RedisService),
    email,
    storage,
    push,
    close: () => app.close(),
  };
}

function blockOutboundFetch(): void {
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    if (url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') {
      throw new Error(`Outbound request blocked in integration tests: ${url.origin}`);
    }
    return realFetch(input, init);
  }) as typeof fetch;
}
