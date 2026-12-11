import type { NextRequest } from 'next/server';
import { forwardToApi, invalidId, isUuid } from '@/lib/admin-route';

type Context = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Context) {
  const { id } = await params;
  if (!isUuid(id)) return invalidId();
  return forwardToApi(req, 'PATCH', `/v1/admin/plans/${id}`, { body: true });
}

export async function DELETE(req: NextRequest, { params }: Context) {
  const { id } = await params;
  if (!isUuid(id)) return invalidId();
  return forwardToApi(req, 'DELETE', `/v1/admin/plans/${id}`);
}
