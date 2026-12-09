import type { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { ClientIpService } from './client-ip.service';

const makeConfig = (trust: boolean) => ({ get: jest.fn().mockReturnValue(trust) }) as unknown as ConfigService;

const makeReq = (headers: Record<string, string>, ip = '203.0.113.7') =>
  ({ headers, ip, socket: { remoteAddress: '10.0.0.1' } }) as unknown as Request;

describe('ClientIpService', () => {
  it('uses req.ip and ignores a client-supplied X-Forwarded-For', () => {
    const service = new ClientIpService(makeConfig(false));
    expect(service.resolve(makeReq({ 'x-forwarded-for': '1.2.3.4, 5.6.7.8' }))).toBe('203.0.113.7');
  });

  it('ignores CF-Connecting-IP unless it is trusted', () => {
    const service = new ClientIpService(makeConfig(false));
    expect(service.resolve(makeReq({ 'cf-connecting-ip': '198.51.100.9' }))).toBe('203.0.113.7');
  });

  it('uses CF-Connecting-IP when trusted', () => {
    const service = new ClientIpService(makeConfig(true));
    expect(service.resolve(makeReq({ 'cf-connecting-ip': ' 198.51.100.9 ' }))).toBe('198.51.100.9');
  });

  it('falls back to req.ip when the trusted header is missing or not an IP', () => {
    const service = new ClientIpService(makeConfig(true));
    expect(service.resolve(makeReq({}))).toBe('203.0.113.7');
    expect(service.resolve(makeReq({ 'cf-connecting-ip': 'not-an-ip' }))).toBe('203.0.113.7');
  });

  it('falls back to the socket address when req.ip is unset', () => {
    const service = new ClientIpService(makeConfig(false));
    const req = { headers: {}, socket: { remoteAddress: '10.0.0.1' } } as unknown as Request;
    expect(service.resolve(req)).toBe('10.0.0.1');
  });
});
