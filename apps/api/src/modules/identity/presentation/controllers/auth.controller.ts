import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { ClientIpService } from '../../../../common/rate-limiter/client-ip.service';
import { AuthThrottle } from '../guards/auth-throttle.guard';

/** Token refresh and the login-page lookup run on every app start, so they get more room than sign-in. */
const FREQUENT_AUTH_ROUTE_LIMIT = 30;
import { ResolveCodeUseCase } from '../../application/use-cases/resolve-code.use-case';
import { OrgLoginUseCase } from '../../application/use-cases/org-login.use-case';
import { GymLoginUseCase } from '../../application/use-cases/gym-login.use-case';
import { RefreshTokenUseCase } from '../../application/use-cases/refresh-token.use-case';
import { LogoutUseCase } from '../../application/use-cases/logout.use-case';
import { ActivateAccountUseCase } from '../../application/use-cases/activate-account.use-case';
import { AdminLoginUseCase } from '../../application/use-cases/admin-login.use-case';
import { RequestPasswordResetUseCase } from '../../application/use-cases/request-password-reset.use-case';
import { ResetPasswordUseCase } from '../../application/use-cases/reset-password.use-case';
import { SetupAdminMfaUseCase } from '../../application/use-cases/setup-admin-mfa.use-case';
import { EnableAdminMfaUseCase } from '../../application/use-cases/enable-admin-mfa.use-case';
import { VerifyAdminMfaUseCase } from '../../application/use-cases/verify-admin-mfa.use-case';
import { AdminLogoutUseCase } from '../../application/use-cases/admin-logout.use-case';
import { SystemAdminGuard } from '../../../admin/presentation/guards/system-admin.guard';
import type { SystemAdminAuthUser } from '../../../../common/types/auth.types';
import { ResolveCodeDto } from '../dto/resolve-code.dto';
import { OrgLoginDto } from '../dto/org-login.dto';
import { GymLoginDto } from '../dto/gym-login.dto';
import { RefreshTokenDto } from '../dto/refresh-token.dto';
import { LogoutDto } from '../dto/logout.dto';
import { ActivateAccountDto } from '../dto/activate-account.dto';
import { AdminLoginDto } from '../dto/admin-login.dto';
import { RequestPasswordResetDto } from '../dto/request-password-reset.dto';
import { ResetPasswordDto } from '../dto/reset-password.dto';
import { AdminMfaTokenDto, EnableAdminMfaDto, VerifyAdminMfaDto } from '../dto/admin-mfa.dto';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly resolveCodeUseCase: ResolveCodeUseCase,
    private readonly orgLoginUseCase: OrgLoginUseCase,
    private readonly gymLoginUseCase: GymLoginUseCase,
    private readonly refreshToken: RefreshTokenUseCase,
    private readonly logout: LogoutUseCase,
    private readonly activateAccount: ActivateAccountUseCase,
    private readonly adminLogin: AdminLoginUseCase,
    private readonly requestPasswordReset: RequestPasswordResetUseCase,
    private readonly resetPassword: ResetPasswordUseCase,
    private readonly setupAdminMfa: SetupAdminMfaUseCase,
    private readonly enableAdminMfa: EnableAdminMfaUseCase,
    private readonly verifyAdminMfa: VerifyAdminMfaUseCase,
    private readonly adminLogout: AdminLogoutUseCase,
    private readonly clientIp: ClientIpService,
  ) {}

  /**
   * POST /auth/resolve-code
   * Public. Resolves an org slug or gym code and returns the context for the login screen.
   */
  @Post('resolve-code')
  @AuthThrottle(FREQUENT_AUTH_ROUTE_LIMIT)
  @HttpCode(HttpStatus.OK)
  async resolveCode(@Body() dto: ResolveCodeDto) {
    return this.resolveCodeUseCase.execute(dto.code);
  }

  /**
   * POST /auth/org/login
   * Issues an org-level JWT for org owners and admins.
   */
  @Post('org/login')
  @AuthThrottle()
  @HttpCode(HttpStatus.OK)
  async orgLogin(@Body() dto: OrgLoginDto, @Req() req: Request) {
    return this.orgLoginUseCase.execute(dto.orgSlug, dto.email, dto.password, this.clientIp.resolve(req));
  }

  /**
   * POST /auth/gym/login
   * Issues a gym-level JWT for gym staff and members.
   */
  @Post('gym/login')
  @AuthThrottle()
  @HttpCode(HttpStatus.OK)
  async gymLogin(@Body() dto: GymLoginDto, @Req() req: Request) {
    return this.gymLoginUseCase.execute(dto.gymCode, dto.email, dto.password, this.clientIp.resolve(req));
  }

  /**
   * POST /auth/refresh
   * Rotates the refresh token and issues a new access token.
   */
  @Post('refresh')
  @AuthThrottle(FREQUENT_AUTH_ROUTE_LIMIT)
  @HttpCode(HttpStatus.OK)
  async refresh(@Body() dto: RefreshTokenDto) {
    return this.refreshToken.execute(dto.refreshToken);
  }

  /**
   * POST /auth/logout
   * Revokes the refresh token, and deletes the device's push token when one is sent. Idempotent.
   */
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logoutUser(@Body() dto: LogoutDto) {
    await this.logout.execute(dto.refreshToken, dto.pushToken);
  }

  /**
   * POST /auth/activate
   * Sets the user's password and marks the account as verified.
   * Consumes the one-time invitation token. Returns where a web user signs in next.
   */
  @Post('activate')
  @AuthThrottle()
  @HttpCode(HttpStatus.OK)
  activate(@Body() dto: ActivateAccountDto) {
    return this.activateAccount.execute(dto.token, dto.password);
  }

  /**
   * POST /auth/admin/login
   * Password step for system admins. Returns a 5-minute mfaToken and whether the admin
   * continues with a code (`mfaRequired`) or sets up an authenticator (`mfaSetupRequired`).
   */
  @Post('admin/login')
  @AuthThrottle()
  @HttpCode(HttpStatus.OK)
  async adminLoginEndpoint(@Body() dto: AdminLoginDto, @Req() req: Request) {
    return this.adminLogin.execute(dto.email, dto.password, this.clientIp.resolve(req));
  }

  /**
   * POST /auth/admin/mfa/setup
   * Starts authenticator enrolment: QR code, otpauth URL and the secret for manual entry.
   */
  @Post('admin/mfa/setup')
  @AuthThrottle()
  @HttpCode(HttpStatus.OK)
  setupAdminMfaEndpoint(@Body() dto: AdminMfaTokenDto) {
    return this.setupAdminMfa.execute(dto.mfaToken);
  }

  /**
   * POST /auth/admin/mfa/enable
   * Confirms the first code. Returns the admin access token and 10 backup codes (shown once).
   */
  @Post('admin/mfa/enable')
  @AuthThrottle()
  @HttpCode(HttpStatus.OK)
  enableAdminMfaEndpoint(@Body() dto: EnableAdminMfaDto, @Req() req: Request) {
    return this.enableAdminMfa.execute(dto.mfaToken, dto.code, this.clientIp.resolve(req));
  }

  /**
   * POST /auth/admin/mfa/verify
   * Code step for an enrolled admin: an authenticator code or a backup code. Returns the admin access token.
   */
  @Post('admin/mfa/verify')
  @AuthThrottle()
  @HttpCode(HttpStatus.OK)
  verifyAdminMfaEndpoint(@Body() dto: VerifyAdminMfaDto, @Req() req: Request) {
    return this.verifyAdminMfa.execute(
      dto.mfaToken,
      { code: dto.code, backupCode: dto.backupCode },
      this.clientIp.resolve(req),
    );
  }

  /**
   * POST /auth/admin/logout
   * Signed-in system admins. Ends the admin's session on the server: the token is refused from the next request.
   */
  @Post('admin/logout')
  @UseGuards(SystemAdminGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  async adminLogoutEndpoint(@Req() req: Request & { admin: SystemAdminAuthUser }): Promise<void> {
    await this.adminLogout.execute(req.admin);
  }

  /**
   * POST /auth/forgot-password
   * Public. Always returns 204 to prevent email enumeration. The reset link is emailed, never returned.
   */
  @Post('forgot-password')
  @AuthThrottle()
  @HttpCode(HttpStatus.NO_CONTENT)
  forgotPassword(@Body() dto: RequestPasswordResetDto): void {
    this.requestPasswordReset.execute(dto.email);
  }

  /**
   * POST /auth/reset-password
   * Public. Validates the reset token, updates the password, and revokes all active sessions.
   */
  @Post('reset-password')
  @AuthThrottle()
  @HttpCode(HttpStatus.NO_CONTENT)
  async resetUserPassword(@Body() dto: ResetPasswordDto) {
    await this.resetPassword.execute(dto.token, dto.password);
  }
}
