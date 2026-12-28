import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LeadsRepository, type CreateSignupRequestInput } from '../../infrastructure/persistence/leads.repository';
import { RateLimiterService } from '../../../../common/rate-limiter/rate-limiter.service';
import { EmailService } from '../../../../common/email/email.service';
import { TooManyRequestsError } from '../../../../common/errors';
import { ipRateLimitSubject } from '../../../../common/rate-limiter/ip-subject';

const RATE_LIMIT = 5;
const RATE_WINDOW_SECONDS = 60 * 60;
const DAY_SECONDS = 24 * 60 * 60;
export const DEFAULT_SIGNUP_REQUEST_DAILY_CAP = 200;

export interface SubmitSignupRequestInput extends CreateSignupRequestInput {
  website?: string;
}

@Injectable()
export class CreateSignupRequestUseCase {
  private readonly logger = new Logger(CreateSignupRequestUseCase.name);
  private readonly dailyCap: number;

  constructor(
    private readonly repo: LeadsRepository,
    private readonly rateLimiter: RateLimiterService,
    private readonly email: EmailService,
    private readonly config: ConfigService,
  ) {
    this.dailyCap = config.get<number>('app.signupRequestDailyCap') ?? DEFAULT_SIGNUP_REQUEST_DAILY_CAP;
  }

  async execute(input: SubmitSignupRequestInput, ip: string) {
    // Per IP (an IPv6 /64 counts as one), then all visitors together per UTC day: every saved request
    // sends an email, so the total has a ceiling.
    const subject = ipRateLimitSubject(ip);
    const withinLimit = await this.rateLimiter.hit(`signup-request:${subject}`, RATE_LIMIT, RATE_WINDOW_SECONDS);
    if (!withinLimit) {
      throw new TooManyRequestsError('Too many submissions — please try again later');
    }

    const { website, ...lead } = input;
    if (website) return null;

    const day = new Date().toISOString().slice(0, 10);
    if (!(await this.rateLimiter.hit(`signup-request:global:${day}`, this.dailyCap, DAY_SECONDS))) {
      this.logger.warn(`sign-up request daily cap reached (${this.dailyCap} requests, day=${day})`);
      throw new TooManyRequestsError('Too many submissions — please try again later', 'SIGNUP_DAILY_CAP_REACHED');
    }

    const created = await this.repo.create(lead);
    await this.notify(lead);
    return created;
  }

  private async notify(lead: CreateSignupRequestInput) {
    const to = this.config.get<string>('LEADS_NOTIFY_EMAIL');
    if (!to) {
      this.logger.warn('LEADS_NOTIFY_EMAIL is not set; skipping the new lead notification.');
      return;
    }
    await this.email.sendLeadNotification({ to, lead });
  }
}
