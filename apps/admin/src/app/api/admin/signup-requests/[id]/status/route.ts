import type { NextRequest } from 'next/server';
import { forwardToApi, invalidId, isUuid } from '@/lib/admin-route';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return invalidId();
  return forwardToApi(req, 'PATCH', `/v1/admin/signup-requests/${id}/status`, { body: true });
}
