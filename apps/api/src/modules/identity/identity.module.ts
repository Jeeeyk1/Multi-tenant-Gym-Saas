import { Module } from '@nestjs/common';
import { AuthController } from './presentation/controllers/auth.controller';
import { ResolveCodeUseCase } from './application/use-cases/resolve-code.use-case';
import { OrgLoginUseCase } from './application/use-cases/org-login.use-case';
import { GymLoginUseCase } from './application/use-cases/gym-login.use-case';
import { RefreshTokenUseCase } from './application/use-cases/refresh-token.use-case';
import { LogoutUseCase } from './application/use-cases/logout.use-case';
import { ActivateAccountUseCase } from './application/use-cases/activate-account.use-case';
import { AdminLoginUseCase } from './application/use-cases/admin-login.use-case';
import { RequestPasswordResetUseCase } from './application/use-cases/request-password-reset.use-case';
import { ResetPasswordUseCase } from './application/use-cases/reset-password.use-case';
import { IdentityRepository } from './infrastructure/persistence/identity.repository';
import { RateLimiterService } from '../../common/rate-limiter/rate-limiter.service';
import { ClientIpService } from '../../common/rate-limiter/client-ip.service';
import { AuthThrottleGuard } from './presentation/guards/auth-throttle.guard';
import { LoginLockoutService } from './application/services/login-lockout.service';
import { AdminMfaChallengeService } from './application/services/admin-mfa-challenge.service';
import { SetupAdminMfaUseCase } from './application/use-cases/setup-admin-mfa.use-case';
import { EnableAdminMfaUseCase } from './application/use-cases/enable-admin-mfa.use-case';
import { AdminLogoutUseCase } from './application/use-cases/admin-logout.use-case';
import { VerifyAdminMfaUseCase } from './application/use-cases/verify-admin-mfa.use-case';
import { MfaSecretCipher } from './infrastructure/mfa/mfa-secret-cipher';
import { TotpAdapter } from './infrastructure/mfa/totp.adapter';
import { SessionRevocationService } from './application/services/session-revocation.service';
import { ChatModule } from '../chat/chat.module';

@Module({
  imports: [ChatModule],
  controllers: [AuthController],
  providers: [
    IdentityRepository,
    RateLimiterService,
    ClientIpService,
    AuthThrottleGuard,
    LoginLockoutService,
    ResolveCodeUseCase,
    OrgLoginUseCase,
    GymLoginUseCase,
    RefreshTokenUseCase,
    LogoutUseCase,
    ActivateAccountUseCase,
    AdminLoginUseCase,
    RequestPasswordResetUseCase,
    ResetPasswordUseCase,
    MfaSecretCipher,
    TotpAdapter,
    AdminMfaChallengeService,
    SetupAdminMfaUseCase,
    EnableAdminMfaUseCase,
    VerifyAdminMfaUseCase,
    AdminLogoutUseCase,
    SessionRevocationService,
  ],
  // The throttle guard (and what it needs) is shared with other modules' public auth routes, e.g. staff invitations.
  exports: [SessionRevocationService, AuthThrottleGuard, RateLimiterService, ClientIpService],
})
export class IdentityModule {}
