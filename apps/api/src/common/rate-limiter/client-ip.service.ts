import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import type { Request } from 'express';

/** Visitor IP forwarded by our own web and admin servers when they call the API on a visitor's behalf. */
export const INTERNAL_CLIENT_IP_HEADER = 'x-fitops-client-ip';
/** Shared secret (INTERNAL_PROXY_SECRET) that proves the request comes from our web or admin server. */
export const INTERNAL_PROXY_SECRET_HEADER = 'x-fitops-internal';
/** What `resolve` answers when the request's address isn't a valid IP. */
export const UNKNOWN_CLIENT_IP = 'unknown';

/**
 * The one place that decides a request's client IP for rate limiting.
 *
 * - `X-FitOps-Client-IP` when the request also carries `X-FitOps-Internal` equal to
 *   INTERNAL_PROXY_SECRET (compared in constant time) and the value is a valid IP. The web and
 *   admin servers call the API server-side, so without this every web visitor would share the
 *   server's IP. When the secret is unset both headers are ignored.
 * - `CF-Connecting-IP` only when TRUST_CF_CONNECTING_IP=true, i.e. the app is reachable only
 *   through Cloudflare (which overwrites that header). Never enable it on an origin that
 *   accepts direct traffic.
 * - `req.ip` otherwise. Express `trust proxy` is set to one hop in configure-app.ts, so this is the
 *   address the proxy in front of the app saw, not a value the client can choose.
 */
@Injectable()
export class ClientIpService {
  private readonly trustCfConnectingIp: boolean;
  private readonly internalSecretDigest: Buffer | null;

  constructor(config: ConfigService) {
    this.trustCfConnectingIp = config.get<boolean>('app.trustCfConnectingIp') ?? false;
    const secret = config.get<string>('app.internalProxySecret');
    this.internalSecretDigest = secret ? digest(secret) : null;
  }

  resolve(req: Request): string {
    const forwarded = this.internalClientIp(req);
    if (forwarded) return forwarded;
    if (this.trustCfConnectingIp) {
      const value = headerValue(req, 'cf-connecting-ip');
      if (isIP(value)) return value;
    }
    // Express derives req.ip from the proxy hop it trusts; still accept only a real IP, so a malformed value never
    // reaches rate-limit keys, logs or the audit trail.
    const direct = req.ip ?? req.socket?.remoteAddress;
    return direct && isIP(direct) ? direct : UNKNOWN_CLIENT_IP;
  }

  /** The visitor IP our own server forwarded, or null when the request isn't from it. */
  private internalClientIp(req: Request): string | null {
    if (!this.internalSecretDigest) return null;
    const presented = headerValue(req, INTERNAL_PROXY_SECRET_HEADER);
    if (!presented || !timingSafeEqual(digest(presented), this.internalSecretDigest)) return null;
    const ip = headerValue(req, INTERNAL_CLIENT_IP_HEADER);
    return isIP(ip) ? ip : null;
  }
}

function headerValue(req: Request, name: string): string {
  const header = req.headers[name];
  return typeof header === 'string' ? header.trim() : '';
}

/** Fixed-length digest, so the comparison takes the same time whatever the presented length. */
function digest(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}
