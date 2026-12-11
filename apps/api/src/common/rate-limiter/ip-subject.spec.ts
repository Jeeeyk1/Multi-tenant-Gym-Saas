import { ipRateLimitSubject } from './ip-subject';

describe('ipRateLimitSubject', () => {
  it('keeps an IPv4 address as it is', () => {
    expect(ipRateLimitSubject('203.0.113.7')).toBe('203.0.113.7');
  });

  it('counts every address of one IPv6 /64 together', () => {
    const a = ipRateLimitSubject('2001:db8:abcd:12:1::1');
    const b = ipRateLimitSubject('2001:0db8:abcd:0012:ffff:eeee:dddd:cccc');
    expect(a).toBe('2001:db8:abcd:12::/64');
    expect(b).toBe(a);
    expect(ipRateLimitSubject('2001:db8:abcd:13::1')).not.toBe(a);
  });

  it('expands :: correctly', () => {
    expect(ipRateLimitSubject('2001:db8::1')).toBe('2001:db8:0:0::/64');
    expect(ipRateLimitSubject('::1')).toBe('0:0:0:0::/64');
  });

  it('treats an IPv4-mapped address as IPv4', () => {
    expect(ipRateLimitSubject('::ffff:198.51.100.4')).toBe('198.51.100.4');
  });

  it('passes through anything that is not an IP', () => {
    expect(ipRateLimitSubject('unknown')).toBe('unknown');
  });
});
