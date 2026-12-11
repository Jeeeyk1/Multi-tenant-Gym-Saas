import fs from 'node:fs';
import path from 'node:path';
import type { NextConfig } from 'next';

/**
 * Response headers come from public/_headers, the file Cloudflare Pages applies in production. Reading it here
 * gives `next start` the same headers, so there is one source. `next dev` skips the CSP (React Refresh needs eval).
 */
function headersFromPagesFile(): { key: string; value: string }[] {
  const file = fs.readFileSync(path.join(__dirname, 'public/_headers'), 'utf8');
  return file
    .split('\n')
    .filter((line) => /^\s+\S/.test(line))
    .map((line) => {
      const [key, ...rest] = line.trim().split(':');
      return { key: key.trim(), value: rest.join(':').trim() };
    })
    .filter(({ key }) => process.env.NODE_ENV === 'production' || key !== 'Content-Security-Policy');
}

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: '/:path*', headers: headersFromPagesFile() }];
  },
};

export default nextConfig;
