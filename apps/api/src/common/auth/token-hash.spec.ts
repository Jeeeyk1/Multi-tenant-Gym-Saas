import { hashToken, issueOneTimeToken, issueToken } from './token-hash';

describe('token-hash', () => {
  it('hashes with SHA-256 as lower-case hex (same as Postgres encode(sha256(...), hex))', () => {
    // echo -n abc | sha256sum
    expect(hashToken('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('issues a one-time token of 32 random bytes whose hash matches', () => {
    const token = issueOneTimeToken();
    expect(token.raw).toMatch(/^[0-9a-f]{64}$/);
    expect(token.hash).toBe(hashToken(token.raw));
    expect(token.hash).not.toBe(token.raw);
  });

  it('issues a different token every time', () => {
    expect(issueToken(48).raw).not.toBe(issueToken(48).raw);
    expect(issueToken(48).raw).toHaveLength(96);
  });
});
