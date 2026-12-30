import type { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { ClientIpService } from './client-ip.service';

const SECRET = 's'.repeat(40);

const makeConfig = (trust: boolean, internalProxySecret?: string) =>
  ({
    get: jest.fn((key: string) =>
      key === 'app.trustCfConnectingIp' ? trust : key === 'app.internalProxySecret' ? internalProxySecret : undefined,
    ),
  }) as unknown as ConfigService;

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

  it("answers 'unknown' when the address is not an IP, whatever its length", () => {
    const service = new ClientIpService(makeConfig(false));
    expect(service.resolve(makeReq({}, 'x'.repeat(500)))).toBe('unknown');
    expect(service.resolve({ headers: {}, socket: {} } as unknown as Request)).toBe('unknown');
    expect(service.resolve(makeReq({}, '2001:db8::1'))).toBe('2001:db8::1');
  });

  describe('internal callers (web and admin servers)', () => {
    const internal = (secret: string, ip: string) => ({ 'x-fitops-internal': secret, 'x-fitops-client-ip': ip });

    it('uses the forwarded visitor IP when the secret matches', () => {
      const service = new ClientIpService(makeConfig(false, SECRET));
      expect(service.resolve(makeReq(internal(SECRET, '198.51.100.20')))).toBe('198.51.100.20');
      expect(service.resolve(makeReq(internal(SECRET, '2001:db8::1')))).toBe('2001:db8::1');
    });

    it('takes precedence over CF-Connecting-IP (the web server is the Cloudflare client)', () => {
      const service = new ClientIpService(makeConfig(true, SECRET));
      const req = makeReq({ ...internal(SECRET, '198.51.100.20'), 'cf-connecting-ip': '198.51.100.9' });
      expect(service.resolve(req)).toBe('198.51.100.20');
    });

    it('ignores the forwarded IP when the secret is wrong or missing', () => {
      const service = new ClientIpService(makeConfig(false, SECRET));
      expect(service.resolve(makeReq(internal('wrong', '198.51.100.20')))).toBe('203.0.113.7');
      expect(service.resolve(makeReq(internal(`${SECRET}x`, '198.51.100.20')))).toBe('203.0.113.7');
      expect(service.resolve(makeReq({ 'x-fitops-client-ip': '198.51.100.20' }))).toBe('203.0.113.7');
    });

    it('ignores a forwarded value that is not an IP', () => {
      const service = new ClientIpService(makeConfig(false, SECRET));
      expect(service.resolve(makeReq(internal(SECRET, '1.2.3.4, 5.6.7.8')))).toBe('203.0.113.7');
    });

    it('ignores both headers when no secret is configured', () => {
      const service = new ClientIpService(makeConfig(false));
      expect(service.resolve(makeReq(internal('', '198.51.100.20')))).toBe('203.0.113.7');
    });
  });
});
