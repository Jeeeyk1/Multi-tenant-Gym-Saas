import axios, { AxiosError, type AxiosInstance } from 'axios';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { SERVER_API_URL, proxyHeaders } from './internal-api';
import { SESSION_ENDED_PATH } from './session';

export interface ApiError {
  message: string;
  code?: string;
  statusCode?: number;
}

function normalizeError(err: unknown): never {
  if (axios.isAxiosError(err)) {
    const e = err as AxiosError<{ message?: string; code?: string }>;
    const message = e.response?.data?.message ?? e.message ?? 'Request failed';
    const code = e.response?.data?.code;
    const statusCode = e.response?.status;
    const apiErr = new Error(message) as Error & ApiError;
    apiErr.code = code;
    apiErr.statusCode = statusCode;
    throw apiErr;
  }
  throw err;
}

async function createClient(): Promise<AxiosInstance> {
  const store = await cookies();
  const token = store.get('admin_token')?.value;

  return axios.create({
    baseURL: SERVER_API_URL,
    headers: {
      'Content-Type': 'application/json',
      ...(await proxyHeaders()),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
}

/** Unauthenticated client for the admin login endpoint. */
export const authClient = axios.create({
  baseURL: SERVER_API_URL,
  headers: { 'Content-Type': 'application/json' },
});

// Admin sign-in is rate limited per visitor, so these calls carry the visitor IP.
authClient.interceptors.request.use(async (config) => {
  config.headers.set(await proxyHeaders());
  return config;
});

export const api = {
  get: async <T>(endpoint: string): Promise<T> => {
    const client = await createClient();
    try {
      const { data } = await client.get<T>(endpoint);
      return data;
    } catch (err) {
      normalizeError(err);
    }
  },

  post: async <T>(endpoint: string, body?: unknown): Promise<T> => {
    const client = await createClient();
    try {
      const { data } = await client.post<T>(endpoint, body);
      return data;
    } catch (err) {
      normalizeError(err);
    }
  },

  patch: async <T>(endpoint: string, body?: unknown): Promise<T> => {
    const client = await createClient();
    try {
      const { data } = await client.patch<T>(endpoint, body);
      return data;
    } catch (err) {
      normalizeError(err);
    }
  },

  delete: async <T>(endpoint: string): Promise<T> => {
    const client = await createClient();
    try {
      const { data } = await client.delete<T>(endpoint);
      return data;
    } catch (err) {
      normalizeError(err);
    }
  },
};

/** Why a page's data didn't load: the API wasn't reached, it has no such record, or it failed. */
export type LoadFailure = 'unreachable' | 'not-found' | 'failed';

export type LoadResult<T> = { data: T; failure: null } | { data: null; failure: LoadFailure };

/**
 * GET for a page's data. A session the API refuses goes to sign-in, so it never looks like an
 * empty list or an API outage.
 */
export async function load<T>(endpoint: string): Promise<LoadResult<T>> {
  try {
    return { data: await api.get<T>(endpoint), failure: null };
  } catch (err) {
    const status = (err as Partial<ApiError>).statusCode;
    if (status === 401) redirect(SESSION_ENDED_PATH);
    if (status === undefined) return { data: null, failure: 'unreachable' };
    if (status === 404) return { data: null, failure: 'not-found' };
    return { data: null, failure: 'failed' };
  }
}
