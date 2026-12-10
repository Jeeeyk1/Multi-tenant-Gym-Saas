import { api, SLOW_REQUEST_TIMEOUT_MS } from './api';
import type { AiUsageView, InsightsResult, InsightsHistoryTurn } from '../types';

export const insightsService = {
  query: (gymId: string, message: string, history: InsightsHistoryTurn[], idempotencyKey?: string) =>
    api.post<InsightsResult>(`/gyms/${gymId}/insights/query`, { message, history }, {
      timeoutMs: SLOW_REQUEST_TIMEOUT_MS,
      idempotencyKey,
    }),
  usage: (gymId: string) => api.get<AiUsageView>(`/gyms/${gymId}/insights/usage`),
  confirmAction: (gymId: string, actionId: string, idempotencyKey?: string) =>
    api.post<{ ok: true; message: string }>(`/gyms/${gymId}/insights/actions/${actionId}/confirm`, undefined, {
      idempotencyKey,
    }),
  cancelAction: (gymId: string, actionId: string) => api.post<void>(`/gyms/${gymId}/insights/actions/${actionId}/cancel`),
};
