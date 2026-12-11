import { isIPv4, isIPv6 } from 'node:net';

/**
 * What a per-IP limit counts. IPv4: the address. IPv6: its /64 network, because one customer usually
 * gets a whole /64 and could otherwise use a new address per request. IPv4-mapped IPv6 addresses
 * (::ffff:1.2.3.4) count as the IPv4 address.
 */
export function ipRateLimitSubject(ip: string): string {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (mapped && isIPv4(mapped[1])) return mapped[1];
  if (!isIPv6(ip)) return ip;
  return `${expandIPv6(ip).slice(0, 4).join(':')}::/64`;
}

/** The 8 hextets of an IPv6 address, lower-case and without leading zeros. */
function expandIPv6(ip: string): string[] {
  const withoutZone = ip.split('%')[0];
  const [head, tail] = withoutZone.includes('::') ? withoutZone.split('::') : [withoutZone, undefined];
  const headParts = head ? head.split(':') : [];
  const tailParts = tail ? tail.split(':') : [];
  // An embedded IPv4 tail (e.g. ::1.2.3.4) is two hextets; only the first four hextets matter here.
  const missing = 8 - headParts.length - tailParts.length;
  const parts = tail === undefined ? headParts : [...headParts, ...Array<string>(Math.max(missing, 0)).fill('0'), ...tailParts];
  return parts.map((part) => (part.includes('.') ? part : (parseInt(part || '0', 16) || 0).toString(16)));
}
