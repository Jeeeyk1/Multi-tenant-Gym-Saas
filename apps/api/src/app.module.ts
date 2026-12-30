import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { ScheduleModule } from '@nestjs/schedule';
import * as Joi from 'joi';
import { DEFAULT_TIME_ZONE, isValidTimeZone } from './common/time/time-zone';
import { appConfig } from './config/app.config';
import { databaseConfig } from './config/database.config';
import { jwtConfig } from './config/jwt.config';
import { decodeMfaKey, mfaConfig } from './config/mfa.config';
import { redisConfig } from './config/redis.config';
import { PrismaModule } from './common/prisma/prisma.module';
import { RedisModule } from './common/redis/redis.module';
import { CacheModule } from './common/cache/cache.module';
import { HealthModule } from './modules/health/health.module';
import { IdentityModule } from './modules/identity/identity.module';
import { OrganizationModule } from './modules/organization/organization.module';
import { GymModule } from './modules/gym/gym.module';
import { StaffModule } from './modules/staff/staff.module';
import { MembershipPlansModule } from './modules/membership-plans/membership-plans.module';
import { MembersModule } from './modules/members/members.module';
import { CheckInsModule } from './modules/check-ins/check-ins.module';
import { RenewalsModule } from './modules/renewals/renewals.module';
import { AnnouncementsModule } from './modules/announcements/announcements.module';
import { ChatModule } from './modules/chat/chat.module';
import { CronModule } from './cron/cron.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { AiModule } from './modules/ai/ai.module';
import { FitnessPlanModule } from './modules/fitness-plan/fitness-plan.module';
import { LeaderboardModule } from './modules/leaderboard/leaderboard.module';
import { AdminModule } from './modules/admin/admin.module';
import { PublicModule } from './modules/public/public.module';
import { EmailModule } from './common/email/email.module';
import { WorkoutsModule } from './modules/workouts/workouts.module';
import { ExerciseLibraryModule } from './modules/exercise-library/exercise-library.module';
import { BadgesModule } from './modules/badges/badges.module';
import { ReportsModule } from './modules/reports/reports.module';
import { AiInsightsModule } from './modules/ai-insights/ai-insights.module';
import { BillingModule } from './modules/billing/billing.module';
import { SubscriptionStatusGuard } from './modules/billing/application/subscription-status.guard';
import { GymAccessGuard } from './common/guards/gym-access.guard';
import { AuthTokensModule } from './common/auth/auth-tokens.module';
import { TokenAudience } from './common/enums';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      // CWD when the API starts is apps/api/, so ../../.env is the workspace root .env.
      // All config lives there — apps/api/.env is only for local overrides.
      envFilePath: ['../../.env', '.env'],
      // Under Jest (NODE_ENV=test) only the environment counts, so the integration tests never
      // pick up a developer's real keys or database from .env.
      ignoreEnvFile: process.env.NODE_ENV === 'test',
      load: [appConfig, databaseConfig, redisConfig, jwtConfig, mfaConfig],
      validationSchema: Joi.object({
        NODE_ENV: Joi.string()
          .valid('development', 'production', 'test')
          .default('development'),
        PORT: Joi.number().default(9001),
        // Browser origins (comma-separated). Required in production: the localhost default is for development only.
        CORS_ORIGINS: Joi.string().when('NODE_ENV', { is: 'production', then: Joi.required(), otherwise: Joi.optional() }),
        TRUST_CF_CONNECTING_IP: Joi.boolean().default(false),
        // Shared with the web and admin servers so their X-FitOps-Client-IP header is trusted.
        // Optional; at least 32 characters (openssl rand -base64 48). Empty means unset.
        INTERNAL_PROXY_SECRET: Joi.string().min(32).allow('').optional(),
        // Public landing chat: replies per UTC day across all visitors.
        LANDING_CHAT_DAILY_BUDGET: Joi.number().integer().min(0).default(2000),
        // Public sign-up form: requests per UTC day across all visitors.
        SIGNUP_REQUEST_DAILY_CAP: Joi.number().integer().min(0).default(200),
        // The platform's business zone (an IANA name): admin console totals such as revenue this month use its
        // calendar. Gym figures use each gym's own timezone instead.
        PLATFORM_TIMEZONE: Joi.string().default(DEFAULT_TIME_ZONE).custom((value: string) => {
          if (!isValidTimeZone(value)) throw new Error('PLATFORM_TIMEZONE must be an IANA time zone such as Asia/Manila');
          return value;
        }),
        DATABASE_URL: Joi.string().required(),
        REDIS_URL: Joi.string().required(),
        // Prefix for every Redis key (optional; for several apps sharing one Redis db, such as integration test runs).
        REDIS_KEY_PREFIX: Joi.string().allow('').optional(),
        // Gym and organization tokens. At least 32 characters (openssl rand -base64 48).
        JWT_SECRET: Joi.string().min(32).required(),
        JWT_ACCESS_EXPIRES_IN: Joi.string().default('15m'),
        JWT_REFRESH_EXPIRES_IN: Joi.string().default('7d'),
        // System admin tokens: their own secret, never the same value as JWT_SECRET.
        JWT_ADMIN_SECRET: Joi.string().min(32).invalid(Joi.ref('JWT_SECRET')).required()
          .messages({ 'any.invalid': 'JWT_ADMIN_SECRET must differ from JWT_SECRET' }),
        JWT_ADMIN_EXPIRES_IN: Joi.string().default('1h'),
        JWT_ISSUER: Joi.string().default('gym-saas-api'),
        // Encrypts admin authenticator secrets: 32 bytes, base64 (openssl rand -base64 32).
        MFA_ENCRYPTION_KEY: Joi.string().required().custom((value: string) => {
          decodeMfaKey(value);
          return value;
        }),
        MFA_ISSUER: Joi.string().max(64).default('VerSolutions'),
        // Text AI provider (Groq by default)
        AI_PROVIDER: Joi.string().valid('groq', 'anthropic').default('groq'),
        AI_API_KEY: Joi.string().optional(),
        AI_MODEL: Joi.string().optional(),
        // Provider API base URL. Defaults to the chosen provider's public API.
        AI_BASE_URL: Joi.string().uri().when('AI_PROVIDER', {
          is: 'anthropic',
          then: Joi.string().default('https://api.anthropic.com'),
          otherwise: Joi.string().default('https://api.groq.com/openai/v1'),
        }),
        // Longest any AI call may take (ms). AI SDK clients never retry on their own.
        AI_TIMEOUT_MS: Joi.number().integer().min(1000).max(600_000).default(60_000),
        // Anthropic API base URL for meal photos and the admin assistant.
        ANTHROPIC_BASE_URL: Joi.string().uri().default('https://api.anthropic.com'),
        AI_REASONING_EFFORT: Joi.string().valid('low', 'medium', 'high').default('low'),
        // Vision AI — "Log a Meal" photo analysis runs on Claude (Anthropic).
        // Reuses ANTHROPIC_API_KEY; model overridable without a code change.
        ANTHROPIC_VISION_MODEL: Joi.string().default('claude-haiku-4-5'),
        // Legacy Gemini vision config (no longer wired; kept for easy rollback)
        GEMINI_API_KEY: Joi.string().optional(),
        GEMINI_MODEL: Joi.string().default('gemini-2.0-flash'),
        // Email (Resend)
        RESEND_API_KEY: Joi.string().required(),
        EMAIL_FROM: Joi.string().default('noreply@gym.noetecha.com'),
        // Members must accept the community rules before posting. Off until apps that show the rules ship.
        COMMUNITY_RULES_ENFORCED: Joi.boolean().default(false),
        // Links in emails. Required in production, so an email never links to localhost.
        WEB_URL: Joi.string().uri().when('NODE_ENV', {
          is: 'production',
          then: Joi.required(),
          otherwise: Joi.string().default('http://localhost:9002'),
        }),
        LANDING_URL: Joi.string().uri().when('NODE_ENV', {
          is: 'production',
          then: Joi.required(),
          otherwise: Joi.string().default('http://localhost:9004'),
        }),
        // Public folder of the muscle-map clips, e.g. https://<bucket>.r2.dev/v1. Unset → no clip URLs.
        MUSCLE_CLIPS_BASE_URL: Joi.string().uri().optional(),
        // Public folder of the exercise photos, e.g. https://<bucket>.r2.dev/exercises/v1. Unset → no photo URLs.
        EXERCISE_IMAGES_BASE_URL: Joi.string().uri().optional(),
        // Error reporting (read at startup by instrument.ts). Unset DSN → Sentry off.
        SENTRY_DSN: Joi.string().uri().allow('').optional(),
        SENTRY_ENVIRONMENT: Joi.string().allow('').optional(),
        SENTRY_RELEASE: Joi.string().allow('').optional(),
        SENTRY_TRACES_SAMPLE_RATE: Joi.number().min(0).max(1).default(0),
      }),
    }),
    JwtModule.registerAsync({
      global: true,
      inject: [ConfigService],
      // Defaults for user (app) tokens. Sign and verify through AccessTokenService, which sets the
      // secret, audience and issuer per token kind; these only keep a stray direct call safe.
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('jwt.accessSecret'),
        signOptions: {
          expiresIn: config.getOrThrow<string>('jwt.accessExpiresIn'),
          algorithm: 'HS256',
          audience: TokenAudience.APP,
          issuer: config.getOrThrow<string>('jwt.issuer'),
        },
        verifyOptions: {
          algorithms: ['HS256'],
          audience: TokenAudience.APP,
          issuer: config.getOrThrow<string>('jwt.issuer'),
        },
      }),
    }),
    AuthTokensModule,
    ScheduleModule.forRoot(),
    PrismaModule,
    RedisModule,
    CacheModule,
    HealthModule,
    IdentityModule,
    OrganizationModule,
    GymModule,
    StaffModule,
    MembershipPlansModule,
    MembersModule,
    CheckInsModule,
    RenewalsModule,
    AnnouncementsModule,
    ChatModule,
    CronModule,
    NotificationsModule,
    AiModule,
    FitnessPlanModule,
    LeaderboardModule,
    AdminModule,
    PublicModule,
    EmailModule,
    WorkoutsModule,
    ExerciseLibraryModule,
    BadgesModule,
    ReportsModule,
    AiInsightsModule,
    BillingModule,
  ],
  providers: [
    // Global — enforces tenant isolation on every `:gymId` route (403 on cross-tenant
    // access). Runs before the subscription guard so a foreign gym can't even learn
    // another org's billing state.
    { provide: APP_GUARD, useClass: GymAccessGuard },
    // Global — locks gym-scoped requests when the subscription isn't active (402).
    { provide: APP_GUARD, useClass: SubscriptionStatusGuard },
  ],
})
export class AppModule {}
