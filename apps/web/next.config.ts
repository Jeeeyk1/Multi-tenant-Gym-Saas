import path from 'node:path';
import type { NextConfig } from 'next';

// Sent on every response. The Content-Security-Policy is set per request in src/middleware.ts
// (it carries a fresh script nonce).
const securityHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Self-contained server (.next/standalone) for the Docker image; `next dev` is unaffected.
  // Tracing starts at the repo root so workspace packages and hoisted node_modules are included.
  output: 'standalone',
  outputFileTracingRoot: path.join(__dirname, '../..'),
  transpilePackages: ['@gym-saas/ui', '@gym-saas/contracts', '@gym-saas/utils'],
  // No image optimizer: every <Image> is unoptimized, so /_next/image never fetches or decodes
  // remote images on the server.
  images: {
    unoptimized: true,
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;
