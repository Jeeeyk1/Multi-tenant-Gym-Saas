'use server';

import axios from 'axios';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { authClient } from './api';

const ADMIN_COOKIE = 'admin_token';
/** The 5-minute step between the password and the authenticator code. Never readable by page scripts. */
const MFA_COOKIE = 'admin_mfa';
/**
 * After enrolment, the admin token waits here until the admin confirms they saved their backup codes.
 * Setting admin_token straight away would re-render the login page, which redirects signed-in admins.
 */
const PENDING_COOKIE = 'admin_pending_token';

const COOKIE_OPTS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  // Never sent on requests started by another site, including top-level links into the console.
  sameSite: 'strict' as const,
  path: '/',
  // Matches the API's admin token life (JWT_ADMIN_EXPIRES_IN, 1 hour).
  maxAge: 60 * 60,
};

const MFA_COOKIE_OPTS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict' as const,
  path: '/',
  maxAge: 5 * 60,
};

export type LoginStep = 'password' | 'code' | 'setup';

export interface LoginState {
  step: LoginStep;
  error: string | null;
}

export interface MfaSetupState {
  qrCodeDataUrl: string | null;
  secret: string | null;
  error: string | null;
  /** The sign-in step expired: back to the password. */
  restart: boolean;
}

export interface EnableMfaState {
  backupCodes: string[] | null;
  error: string | null;
  restart: boolean;
}

interface ApiFailure {
  status?: number;
  code?: string;
  message?: string;
  /** From a numeric Retry-After header, when the API sends one. */
  retryAfterSeconds?: number;
}

function decodeJwt(token: string): Record<string, unknown> {
  try {
    const seg = token.split('.')[1];
    return JSON.parse(Buffer.from(seg, 'base64').toString('utf-8'));
  } catch {
    return {};
  }
}

function apiFailure(err: unknown): ApiFailure | null {
  if (!axios.isAxiosError(err) || !err.response) return null;
  const data = err.response.data as { code?: string; message?: string } | undefined;
  const retryAfter = Number(err.response.headers?.['retry-after']);
  return {
    status: err.response.status,
    code: data?.code,
    message: data?.message,
    retryAfterSeconds: Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined,
  };
}

/**
 * The API's code for the per-account sign-in limits (LoginLockoutService), which lock for 15 minutes.
 * The per-IP route throttle (10 a minute) answers 429 without a code.
 */
const ACCOUNT_LOCK_CODE = 'LOGIN_LOCKED';
const ACCOUNT_LOCK_MINUTES = 15;

function waitMessage(minutes: number): string {
  return minutes <= 1
    // The per-IP throttle can answer before the account lock is seen, so the account may already be locked.
    ? 'Too many attempts. Wait a minute, then try again. After repeated failures, sign-in is locked for 15 minutes.'
    : `Too many attempts. Wait ${minutes} minutes, then try again.`;
}

/** A 429's message, with the wait the API asked for rather than always the longest one. */
function tooManyAttempts(failure: ApiFailure): string {
  if (failure.retryAfterSeconds !== undefined) return waitMessage(Math.ceil(failure.retryAfterSeconds / 60));
  return waitMessage(failure.code === ACCOUNT_LOCK_CODE ? ACCOUNT_LOCK_MINUTES : 1);
}

const UNREACHABLE = 'Could not reach the server. Try again shortly.';
const TIMED_OUT = 'Your sign-in timed out. Enter your password again.';

/** A message for a failed code step, and whether the admin has to start again from the password. */
function codeStepError(err: unknown): { error: string; restart: boolean } {
  const failure = apiFailure(err);
  if (!failure) return { error: UNREACHABLE, restart: false };
  if (failure.code === 'MFA_TOKEN_INVALID') return { error: TIMED_OUT, restart: true };
  if (failure.status === 429) return { error: tooManyAttempts(failure), restart: false };
  if (failure.code === 'MFA_CODE_INVALID') {
    return { error: 'That code didn’t work. Check your authenticator app and try again.', restart: false };
  }
  if (failure.status === 400) return { error: 'Enter the 6-digit code from your authenticator app.', restart: false };
  return { error: failure.message ?? UNREACHABLE, restart: false };
}

async function mfaToken(): Promise<string | null> {
  const store = await cookies();
  return store.get(MFA_COOKIE)?.value ?? null;
}

async function signIn(accessToken: string): Promise<void> {
  const store = await cookies();
  store.set(ADMIN_COOKIE, accessToken, COOKIE_OPTS);
  store.delete(MFA_COOKIE);
}

export async function getAdminSession(): Promise<{ id: string; email: string } | null> {
  const store = await cookies();
  const token = store.get(ADMIN_COOKIE)?.value;
  if (!token) return null;

  // Not verified here (the API verifies every call), but a cookie only counts as a session while
  // it is an unexpired admin-audience token. Older or expired cookies go to the sign-in page
  // instead of showing pages full of failed requests.
  const payload = decodeJwt(token);
  if (payload.type !== 'system_admin' || !payload.sub) return null;
  if (payload.aud !== 'admin') return null;
  if (typeof payload.exp !== 'number' || payload.exp * 1000 <= Date.now()) return null;

  return { id: payload.sub as string, email: payload.email as string };
}

export async function requireAdminSession(): Promise<{ id: string; email: string }> {
  const admin = await getAdminSession();
  if (!admin) redirect('/login');
  return admin;
}

/** Password step. On success the admin continues with a code, or sets up an authenticator first. */
export async function adminLogin(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = (formData.get('email') as string | null)?.trim().toLowerCase() ?? '';
  const password = (formData.get('password') as string | null) ?? '';

  if (!email || !password) return { step: 'password', error: 'Email and password are required' };

  try {
    const { data } = await authClient.post<{ mfaToken: string; mfaRequired?: boolean; mfaSetupRequired?: boolean }>(
      '/v1/auth/admin/login',
      { email, password },
    );
    const store = await cookies();
    store.set(MFA_COOKIE, data.mfaToken, MFA_COOKIE_OPTS);
    return { step: data.mfaSetupRequired ? 'setup' : 'code', error: null };
  } catch (err) {
    const failure = apiFailure(err);
    if (failure?.status === 401 || failure?.status === 400) return { step: 'password', error: 'Invalid email or password' };
    if (failure?.status === 429) return { step: 'password', error: tooManyAttempts(failure) };
    return { step: 'password', error: failure?.message ?? UNREACHABLE };
  }
}

/** Code step for an enrolled admin: a 6-digit code, or a backup code. */
export async function verifyAdminMfa(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const token = await mfaToken();
  if (!token) return { step: 'password', error: TIMED_OUT };

  const code = (formData.get('code') as string | null)?.replace(/\s/g, '') ?? '';
  const backupCode = (formData.get('backupCode') as string | null)?.trim() ?? '';
  if (!code && !backupCode) return { step: 'code', error: 'Enter the code from your authenticator app.' };

  let accessToken: string;
  try {
    const { data } = await authClient.post<{ accessToken: string }>(
      '/v1/auth/admin/mfa/verify',
      backupCode ? { mfaToken: token, backupCode } : { mfaToken: token, code },
    );
    accessToken = data.accessToken;
  } catch (err) {
    const { error, restart } = codeStepError(err);
    return { step: restart ? 'password' : 'code', error };
  }

  await signIn(accessToken);
  redirect('/dashboard');
}

/** First half of enrolment: the QR code and the key for manual entry. */
export async function startAdminMfaSetup(): Promise<MfaSetupState> {
  const token = await mfaToken();
  if (!token) return { qrCodeDataUrl: null, secret: null, error: TIMED_OUT, restart: true };

  try {
    const { data } = await authClient.post<{ qrCodeDataUrl: string; secret: string }>('/v1/auth/admin/mfa/setup', {
      mfaToken: token,
    });
    return { qrCodeDataUrl: data.qrCodeDataUrl, secret: data.secret, error: null, restart: false };
  } catch (err) {
    const { error, restart } = codeStepError(err);
    return { qrCodeDataUrl: null, secret: null, error, restart };
  }
}

/** Second half of enrolment: confirm a code. Signs the admin in and returns the backup codes once. */
export async function enableAdminMfa(_prev: EnableMfaState, formData: FormData): Promise<EnableMfaState> {
  const token = await mfaToken();
  if (!token) return { backupCodes: null, error: TIMED_OUT, restart: true };

  const code = (formData.get('code') as string | null)?.replace(/\s/g, '') ?? '';
  if (!code) return { backupCodes: null, error: 'Enter the 6-digit code from your authenticator app.', restart: false };

  try {
    const { data } = await authClient.post<{ accessToken: string; backupCodes: string[] }>(
      '/v1/auth/admin/mfa/enable',
      { mfaToken: token, code },
    );
    const store = await cookies();
    store.set(PENDING_COOKIE, data.accessToken, MFA_COOKIE_OPTS);
    store.delete(MFA_COOKIE);
    return { backupCodes: data.backupCodes, error: null, restart: false };
  } catch (err) {
    const { error, restart } = codeStepError(err);
    return { backupCodes: null, error, restart };
  }
}

/** "I've saved these codes": finishes the first sign-in. */
export async function finishAdminMfaSetup(): Promise<void> {
  const store = await cookies();
  const token = store.get(PENDING_COOKIE)?.value;
  store.delete(PENDING_COOKIE);
  if (!token) redirect('/login');
  store.set(ADMIN_COOKIE, token, COOKIE_OPTS);
  redirect('/dashboard');
}

/** Leaves the code step and forgets the half-finished sign-in. */
export async function cancelAdminMfa(): Promise<void> {
  const store = await cookies();
  store.delete(MFA_COOKIE);
}

/**
 * Ends the session on the API first (the token is refused from then on), then clears the cookies. The cookies are
 * cleared even when the API can't be reached, so the browser is signed out either way.
 */
export async function adminLogout(): Promise<void> {
  const store = await cookies();
  const token = store.get(ADMIN_COOKIE)?.value;
  if (token) {
    try {
      await authClient.post('/v1/auth/admin/logout', undefined, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 5000,
      });
    } catch {
      // An expired or already-ended token answers 401: nothing left to end.
    }
  }
  store.delete(ADMIN_COOKIE);
  store.delete(MFA_COOKIE);
  store.delete(PENDING_COOKIE);
  redirect('/login');
}
