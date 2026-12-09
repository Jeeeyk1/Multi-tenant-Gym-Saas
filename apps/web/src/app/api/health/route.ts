// Liveness probe for the container health check. Static and dependency-free on purpose:
// the API has its own health check, and a slow API shouldn't restart this container.
export const dynamic = 'force-static';

export function GET() {
  return Response.json({ status: 'ok' });
}
