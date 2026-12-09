import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { LandingChatUseCase } from '../../application/use-cases/landing-chat.use-case';
import { ListPublicPlansUseCase } from '../../application/use-cases/list-public-plans.use-case';
import { ClientIpService } from '../../../../common/rate-limiter/client-ip.service';
import { CreateSignupRequestUseCase } from '../../../leads/application/use-cases/create-signup-request.use-case';
import { LandingChatDto } from '../dto/landing-chat.dto';
import { CreateSignupRequestDto } from '../../../leads/presentation/dto/create-signup-request.dto';

@Controller('public')
export class PublicController {
  constructor(
    private readonly listPublicPlans: ListPublicPlansUseCase,
    private readonly landingChat: LandingChatUseCase,
    private readonly createSignupRequest: CreateSignupRequestUseCase,
    private readonly clientIp: ClientIpService,
  ) {}

  /** GET /public/plans — the landing page's plan cards (cached). */
  @Get('plans')
  plans() {
    return this.listPublicPlans.execute();
  }

  /** POST /public/chat — landing assistant. Unauthenticated, so rate-limited by IP. */
  @Post('chat')
  async chat(@Body() dto: LandingChatDto, @Req() req: Request) {
    const reply = await this.landingChat.execute(dto.message, dto.history ?? [], this.clientIp.resolve(req));
    return { reply };
  }

  /** POST /public/signup-requests — free-trial lead capture. Same reply for honeypot hits; never echoes the lead. */
  @Post('signup-requests')
  @HttpCode(HttpStatus.CREATED)
  async submitSignupRequest(@Body() dto: CreateSignupRequestDto, @Req() req: Request) {
    await this.createSignupRequest.execute(dto, this.clientIp.resolve(req));
    return { received: true };
  }
}
