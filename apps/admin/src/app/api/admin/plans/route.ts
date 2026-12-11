import type { NextRequest } from 'next/server';
import { forwardToApi } from '@/lib/admin-route';

export async function GET(req: NextRequest) {
  return forwardToApi(req, 'GET', '/v1/admin/plans');
}

export async function POST(req: NextRequest) {
  return forwardToApi(req, 'POST', '/v1/admin/plans', { body: true });
}
