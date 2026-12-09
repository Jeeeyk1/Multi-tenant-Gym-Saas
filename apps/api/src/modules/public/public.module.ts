import { Module } from '@nestjs/common';
import { AiProviderModule } from '../../common/adapters/ai/ai-provider.module';
import { RateLimiterService } from '../../common/rate-limiter/rate-limiter.service';
import { ClientIpService } from '../../common/rate-limiter/client-ip.service';
import { LeadsModule } from '../leads/leads.module';
import { LandingChatUseCase } from './application/use-cases/landing-chat.use-case';
import { ListPublicPlansUseCase } from './application/use-cases/list-public-plans.use-case';
import { PublicRepository } from './infrastructure/persistence/public.repository';
import { PublicController } from './presentation/controllers/public.controller';

@Module({
  imports: [AiProviderModule, LeadsModule],
  controllers: [PublicController],
  providers: [PublicRepository, ListPublicPlansUseCase, LandingChatUseCase, RateLimiterService, ClientIpService],
})
export class PublicModule {}
