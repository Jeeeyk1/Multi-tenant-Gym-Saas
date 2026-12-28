import type { ConfigService } from '@nestjs/config';

/** Longest an AI call may take when the caller sets no shorter timeout (AI_TIMEOUT_MS). */
export const DEFAULT_AI_TIMEOUT_MS = 60_000;

/**
 * SDK client options every AI provider uses: a timeout, and no automatic retries. A retried call is billed
 * again, and the cost caps count one call per request, so a retry would go uncounted. Callers that want a
 * retry offer one to the person instead.
 */
export interface AiClientOptions {
  timeout: number;
  maxRetries: 0;
}

export function aiClientOptions(config: ConfigService): AiClientOptions {
  return { timeout: config.get<number>('AI_TIMEOUT_MS') ?? DEFAULT_AI_TIMEOUT_MS, maxRetries: 0 };
}
