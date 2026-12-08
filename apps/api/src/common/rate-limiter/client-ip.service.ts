import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isIP } from 'node:net';
import type { Request } from 'express';

/**
 * The one place that decides a request's client IP for rate limiting.
 *
 * - `req.ip` by default. Express `trust proxy` is set to one hop in main.ts, so this is the
 *   address the proxy in front of the app saw, not a value the client can choose.
 * - `CF-Connecting-IP` only when TRUST_CF_CONNECTING_IP=true, i.e. the app is reachable only
 *   through Cloudflare (which overwrites that header). Never enable it on an origin that
 *   accepts direct traffic.
 */
@Injectable()
export class ClientIpService {
  private readonly trustCfConnectingIp: boolean;

  constructor(config: ConfigService) {
    this.trustCfConnectingIp = config.get<boolean>('app.trustCfConnectingIp') ?? false;
  }

  resolve(req: Request): string {
    if (this.trustCfConnectingIp) {
      const header = req.headers['cf-connecting-ip'];
      const value = typeof header === 'string' ? header.trim() : '';
      if (isIP(value)) return value;
    }
    return req.ip ?? req.socket?.remoteAddress ?? 'unknown';
  }
}
