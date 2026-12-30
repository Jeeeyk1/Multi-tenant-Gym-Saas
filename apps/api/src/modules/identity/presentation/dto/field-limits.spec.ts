import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { ActivateAccountDto } from './activate-account.dto';
import { AdminLoginDto } from './admin-login.dto';
import { AdminMfaTokenDto, EnableAdminMfaDto, VerifyAdminMfaDto } from './admin-mfa.dto';
import { GymLoginDto } from './gym-login.dto';
import { LogoutDto } from './logout.dto';
import { OrgLoginDto } from './org-login.dto';
import { RefreshTokenDto } from './refresh-token.dto';
import { RequestPasswordResetDto } from './request-password-reset.dto';
import { ResetPasswordDto } from './reset-password.dto';
import { ResolveCodeDto } from './resolve-code.dto';

type Dto = new () => object;
const failing = (Dto: Dto, body: object) =>
  validateSync(plainToInstance(Dto, body), { whitelist: true, forbidNonWhitelisted: true }).map((e) => e.property);

/** A valid email of exactly `length` characters: a short local part and a long domain (labels of at most 60). */
const emailOf = (length: number) => {
  let domain = 'gym.test';
  while (`ann@${domain}`.length < length) {
    const room = length - `ann@${domain}`.length - 1;
    domain = `${'d'.repeat(Math.min(60, Math.max(room, 1)))}.${domain}`;
  }
  return `ann@${domain}`;
};
const oneTimeToken = 'a'.repeat(64);
const refreshToken = 'b'.repeat(96);
const password = 'k7#pLm2q-Valid';
const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJhIn0.c2lnbmF0dXJl';

describe('identity DTO length limits', () => {
  describe('ActivateAccountDto', () => {
    it('accepts a 64-character token and refuses one over 128', () => {
      expect(failing(ActivateAccountDto, { token: oneTimeToken, password })).toEqual([]);
      expect(failing(ActivateAccountDto, { token: 'a'.repeat(129), password })).toEqual(['token']);
    });
  });

  describe('ResetPasswordDto', () => {
    it('accepts a 64-character token and refuses one over 128', () => {
      expect(failing(ResetPasswordDto, { token: oneTimeToken, password })).toEqual([]);
      expect(failing(ResetPasswordDto, { token: 'a'.repeat(129), password })).toEqual(['token']);
    });
  });

  describe('RefreshTokenDto and LogoutDto', () => {
    it.each([RefreshTokenDto, LogoutDto])('%p accepts a 96-character token and refuses one over 128', (Dto) => {
      expect(failing(Dto, { refreshToken })).toEqual([]);
      expect(failing(Dto, { refreshToken: 'b'.repeat(129) })).toEqual(['refreshToken']);
    });
  });

  describe('GymLoginDto', () => {
    it('accepts a 12-character gym code and a 254-character email (the longest valid one)', () => {
      expect(failing(GymLoginDto, { gymCode: 'IRONGYM2K9PX', email: emailOf(254), password: 'x' })).toEqual([]);
    });

    it('refuses a longer gym code or email', () => {
      expect(failing(GymLoginDto, { gymCode: 'IRONGYM2K9PXQ', email: 'a@gym.test', password: 'x' })).toEqual(['gymCode']);
      expect(failing(GymLoginDto, { gymCode: 'IRON', email: emailOf(256), password: 'x' })).toEqual(['email']);
    });
  });

  describe('OrgLoginDto', () => {
    it('accepts a 100-character slug and refuses a longer slug or email', () => {
      expect(failing(OrgLoginDto, { orgSlug: 's'.repeat(100), email: 'a@gym.test', password: 'x' })).toEqual([]);
      expect(failing(OrgLoginDto, { orgSlug: 's'.repeat(101), email: 'a@gym.test', password: 'x' })).toEqual(['orgSlug']);
      expect(failing(OrgLoginDto, { orgSlug: 'iron', email: emailOf(256), password: 'x' })).toEqual(['email']);
    });
  });

  describe('AdminLoginDto', () => {
    it('accepts the longest valid email and refuses one over 255 characters', () => {
      expect(failing(AdminLoginDto, { email: emailOf(254), password: 'x' })).toEqual([]);
      expect(failing(AdminLoginDto, { email: emailOf(256), password: 'x' })).toEqual(['email']);
    });
  });

  describe('RequestPasswordResetDto', () => {
    it('accepts the longest valid email and refuses one over 255 characters', () => {
      expect(failing(RequestPasswordResetDto, { email: emailOf(254) })).toEqual([]);
      expect(failing(RequestPasswordResetDto, { email: emailOf(256) })).toEqual(['email']);
    });
  });

  describe('login passwords', () => {
    it.each([
      ['GymLoginDto', GymLoginDto, { gymCode: 'IRON', email: 'a@gym.test' }],
      ['OrgLoginDto', OrgLoginDto, { orgSlug: 'iron', email: 'a@gym.test' }],
      ['AdminLoginDto', AdminLoginDto, { email: 'a@gym.test' }],
    ] as const)('%s takes up to 1024 characters, with no strength rules', (_name, Dto, body) => {
      expect(failing(Dto, { ...body, password: 'x' })).toEqual([]);
      expect(failing(Dto, { ...body, password: 'p'.repeat(1024) })).toEqual([]);
      expect(failing(Dto, { ...body, password: 'p'.repeat(1025) })).toEqual(['password']);
    });
  });

  describe('ResolveCodeDto', () => {
    it('takes a gym code or an organization slug, up to 100 characters', () => {
      expect(failing(ResolveCodeDto, { code: 'IRONGYM2K9PX' })).toEqual([]);
      expect(failing(ResolveCodeDto, { code: 's'.repeat(100) })).toEqual([]);
      expect(failing(ResolveCodeDto, { code: 's'.repeat(101) })).toEqual(['code']);
    });
  });

  describe('admin MFA DTOs', () => {
    it('cap the step token at a JWT size', () => {
      expect(failing(AdminMfaTokenDto, { mfaToken: jwt })).toEqual([]);
      expect(failing(AdminMfaTokenDto, { mfaToken: `${jwt}${'a'.repeat(2048)}` })).toEqual(['mfaToken']);
    });

    it('take exactly 6 digits for a code', () => {
      expect(failing(EnableAdminMfaDto, { mfaToken: jwt, code: '123456' })).toEqual([]);
      expect(failing(EnableAdminMfaDto, { mfaToken: jwt, code: '1234567' })).toEqual(['code']);
    });

    it('cap a backup code at 32 characters', () => {
      expect(failing(VerifyAdminMfaDto, { mfaToken: jwt, backupCode: 'k7mq-2xzr-p9tf' })).toEqual([]);
      expect(failing(VerifyAdminMfaDto, { mfaToken: jwt, backupCode: 'k'.repeat(33) })).toEqual(['backupCode']);
    });
  });
});
