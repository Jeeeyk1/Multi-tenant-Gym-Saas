import * as SecureStore from 'expo-secure-store';
import { AuthSessionErrorCode, ClientErrorCode, MembershipAccessErrorCode } from '../constants/enums';
import { API_URL } from '../constants/env';

const BASE_URL = API_URL;

/** Extra fields attached to a thrown Error from a failed API call. */
export interface ApiErrorFields {
  code?: string;
  statusCode?: number;
  /** Correlation id from the API response body — surface it in error UI so a user
   * can quote it, and it can be grepped server-side (see docs/03-engineering/logging-and-observability.md). */
  requestId?: string;
  /** Structured data some errors carry for the app to build its own copy from, e.g. `{ resetsAt }`. */
  details?: Record<string, unknown>;
}

/** Long enough for a slow mobile connection; past it the call fails like being offline, so screens show retry. */
const DEFAULT_TIMEOUT_MS = 20_000;
/** For calls that legitimately take longer: AI generation and photo uploads. */
export const SLOW_REQUEST_TIMEOUT_MS = 60_000;

export interface RequestOptions {
  /** Send the access token, and refresh it once on a 401. Default true. */
  authenticated?: boolean;
  timeoutMs?: number;
  /** Makes a POST safe to retry: the API replays the first response for the same key (see lib/idempotency.ts). */
  idempotencyKey?: string;
}

interface InternalRequestOptions extends RequestOptions {
  /** The one retry after a refresh; a 401 now is thrown as is instead of refreshing again. */
  isRetry?: boolean;
}

function timeoutError(): Error & ApiErrorFields {
  const err = new Error('The request timed out. Check your connection and try again.') as Error & ApiErrorFields;
  err.code = ClientErrorCode.REQUEST_TIMEOUT;
  return err;
}

/**
 * Runs `call` (the fetch and reading its body) with a deadline. A timeout throws REQUEST_TIMEOUT without a status
 * code, so callers treat it like a dropped connection: "couldn't reach the server", retryable (see isRetryableError).
 * Racing the deadline makes it hold even if a body read doesn't honour the abort.
 */
async function withTimeout<T>(timeoutMs: number, call: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(timeoutError());
    }, timeoutMs);
  });
  try {
    return await Promise.race([call(controller.signal), deadline]);
  } catch (err) {
    if (controller.signal.aborted) throw timeoutError();
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

interface ApiErrorBody {
  message?: string;
  code?: string;
  requestId?: string;
  details?: Record<string, unknown>;
}

async function readErrorBody(response: Response): Promise<ApiErrorBody> {
  return response.json().catch(() => ({}));
}

function errorFromBody(body: ApiErrorBody, statusCode: number, fallback: string): Error & ApiErrorFields {
  const err = new Error(body.message ?? fallback) as Error & ApiErrorFields;
  err.code = body.code;
  err.statusCode = statusCode;
  err.requestId = body.requestId;
  err.details = body.details;
  return err;
}

/** The API's error body as a thrown Error, with its code, status and request id. */
async function apiError(response: Response, fallback: string): Promise<Error & ApiErrorFields> {
  return errorFromBody(await readErrorBody(response), response.status, fallback);
}

const KEYS = {
  accessToken: 'access_token',
  refreshToken: 'refresh_token',
  sessionUser: 'session_user',
};

/** Who signed in, from the login response: the access token carries no name or email. */
export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
}

async function getAccessToken(): Promise<string | null> {
  return SecureStore.getItemAsync(KEYS.accessToken);
}

async function getRefreshToken(): Promise<string | null> {
  return SecureStore.getItemAsync(KEYS.refreshToken);
}

export async function storeTokens(accessToken: string, refreshToken: string) {
  await SecureStore.setItemAsync(KEYS.accessToken, accessToken);
  await SecureStore.setItemAsync(KEYS.refreshToken, refreshToken);
}

/** Tries every key even if one fails, so a failure can't leave the refresh token behind; then throws the first error. */
export async function clearTokens() {
  const results = await Promise.allSettled(
    [KEYS.accessToken, KEYS.refreshToken, KEYS.sessionUser].map((key) => SecureStore.deleteItemAsync(key)),
  );
  const failed = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
  if (failed) throw failed.reason;
}

export async function storeSessionUser(user: SessionUser) {
  await SecureStore.setItemAsync(KEYS.sessionUser, JSON.stringify(user));
}

/** The stored user, or null when there is none or it can't be read. */
export async function getSessionUser(): Promise<SessionUser | null> {
  try {
    const raw = await SecureStore.getItemAsync(KEYS.sessionUser);
    return raw ? (JSON.parse(raw) as SessionUser) : null;
  } catch {
    return null;
  }
}

export { getAccessToken, getRefreshToken };

// Registered by AuthContext so we can trigger sign-out from inside the api module.
let unauthorizedHandler: (() => void) | null = null;
export function setUnauthorizedHandler(handler: () => void) {
  unauthorizedHandler = handler;
}

// Registered by AuthContext so a locked gym (402 SUBSCRIPTION_INACTIVE) blocks the app.
let subscriptionInactiveHandler: (() => void) | null = null;
export function setSubscriptionInactiveHandler(handler: () => void) {
  subscriptionInactiveHandler = handler;
}

// Registered by the member area so a write refused with MEMBERSHIP_NOT_ACTIVE refreshes the member's status at once.
let membershipNotActiveHandler: (() => void) | null = null;
export function setMembershipNotActiveHandler(handler: (() => void) | null) {
  membershipNotActiveHandler = handler;
}

/** Called for every refusal with this code, over HTTP or the chat socket. */
export function reportMembershipNotActive() {
  membershipNotActiveHandler?.();
}

/** True when a token is stored, or the keychain can't be read (then the session is treated as live). */
async function hasStoredSession(): Promise<boolean> {
  try {
    return (await getAccessToken()) !== null || (await getRefreshToken()) !== null;
  } catch {
    return true;
  }
}

/**
 * The session is over (refresh refused, or the API said SESSION_ENDED): clear the tokens and let AuthContext send the
 * person to sign-in. The handler runs even if the keychain fails, so the app never stays signed in without a session.
 * With no session stored (signed out already, e.g. a refetch or socket reconnect after sign-out), there is nothing to
 * end: the handler isn't called, so sign-in doesn't say "Your session has ended".
 */
export async function endExpiredSession(): Promise<void> {
  if (!(await hasStoredSession())) return;
  try {
    await clearTokens();
  } finally {
    unauthorizedHandler?.();
  }
}

function sessionEndedError(): Error & ApiErrorFields {
  const err = new Error('Your session has ended. Sign in again.') as Error & ApiErrorFields;
  err.code = AuthSessionErrorCode.SESSION_ENDED;
  err.statusCode = UNAUTHORIZED;
  return err;
}

const UNAUTHORIZED = 401;
const FORBIDDEN = 403;

// Inline refresh to avoid circular dependency with auth.service.ts.
// Returns true if new tokens were stored, false if the server rejected the refresh token (time to sign out).
// Throws when the server couldn't be reached or failed, so a slow connection never signs the member out.
let isRefreshing = false;
let refreshPromise: Promise<boolean> | null = null;

export async function silentRefresh(): Promise<boolean> {
  // Deduplicate concurrent refresh calls — only one in-flight at a time.
  if (isRefreshing && refreshPromise) return refreshPromise;

  isRefreshing = true;
  refreshPromise = (async () => {
    const refreshToken = await getRefreshToken();
    if (!refreshToken) return false;
    const tokens = await withTimeout(DEFAULT_TIMEOUT_MS, async (signal) => {
      const res = await fetch(`${BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
        signal,
      });
      if (res.status === UNAUTHORIZED || res.status === FORBIDDEN) return null;
      if (!res.ok) throw await apiError(res, 'Request failed');
      return await res.json() as { accessToken: string; refreshToken: string };
    });
    if (!tokens) return false;
    await storeTokens(tokens.accessToken, tokens.refreshToken);
    return true;
  })();

  try {
    return await refreshPromise;
  } finally {
    isRefreshing = false;
    refreshPromise = null;
  }
}

async function request<T>(endpoint: string, init: RequestInit = {}, options: InternalRequestOptions = {}): Promise<T> {
  const { authenticated = true, isRetry = false, timeoutMs = DEFAULT_TIMEOUT_MS } = options;
  const headers: Record<string, string> = {
    // An upload's FormData sets its own multipart Content-Type, with the boundary.
    ...(init.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    ...(init.headers as Record<string, string>),
    ...(options.idempotencyKey ? { 'Idempotency-Key': options.idempotencyKey } : {}),
  };

  if (authenticated) {
    const token = await getAccessToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;
  }

  // The body is read inside the deadline too; a 401 is handled after it, so the refresh gets its own.
  type Outcome = { data: T } | { unauthorized: true } | { sessionEnded: true };
  const result = await withTimeout(timeoutMs, async (signal): Promise<Outcome> => {
    const response = await fetch(`${BASE_URL}${endpoint}`, { ...init, headers, signal });

    if (response.status === UNAUTHORIZED && authenticated) {
      const body = await readErrorBody(response);
      // Suspended or removed: the API refuses the refresh too, so don't wait on one (it could time out offline).
      if (body.code === AuthSessionErrorCode.SESSION_ENDED) return { sessionEnded: true };
      if (!isRetry) return { unauthorized: true };
      throw errorFromBody(body, response.status, 'Request failed');
    }

    if (response.status === 402) {
      subscriptionInactiveHandler?.();
    }

    if (!response.ok) {
      const body = await readErrorBody(response);
      if (body.code === MembershipAccessErrorCode.MEMBERSHIP_NOT_ACTIVE) reportMembershipNotActive();
      throw errorFromBody(body, response.status, 'Request failed');
    }

    if (response.status === 204) return { data: undefined as T };

    return { data: (await response.json()) as T };
  });

  if ('data' in result) return result.data;

  if ('unauthorized' in result) {
    // A refresh that couldn't reach the server throws here, keeping the tokens: the caller sees "couldn't reach".
    const refreshed = await silentRefresh();
    if (refreshed) return request<T>(endpoint, init, { ...options, isRetry: true });
  }
  // SESSION_ENDED, or the refresh token was refused: AuthContext signs the person out.
  await endExpiredSession();
  throw sessionEndedError();
}

function jsonBody(body: unknown): string | undefined {
  return body != null ? JSON.stringify(body) : undefined;
}

export const api = {
  get: <T>(endpoint: string, options?: RequestOptions) =>
    request<T>(endpoint, { method: 'GET' }, options),

  post: <T>(endpoint: string, body?: unknown, options?: RequestOptions) =>
    request<T>(endpoint, { method: 'POST', body: jsonBody(body) }, options),

  put: <T>(endpoint: string, body?: unknown, options?: RequestOptions) =>
    request<T>(endpoint, { method: 'PUT', body: jsonBody(body) }, options),

  patch: <T>(endpoint: string, body?: unknown, options?: RequestOptions) =>
    request<T>(endpoint, { method: 'PATCH', body: jsonBody(body) }, options),

  delete: <T>(endpoint: string, options?: RequestOptions, body?: unknown) =>
    request<T>(endpoint, { method: 'DELETE', body: jsonBody(body) }, options),

  // Through request() so an expired access token is refreshed and the upload retried once, like any other call.
  upload: <T>(endpoint: string, formData: FormData, { timeoutMs = SLOW_REQUEST_TIMEOUT_MS }: RequestOptions = {}) =>
    request<T>(endpoint, { method: 'POST', body: formData }, { timeoutMs }),
};
