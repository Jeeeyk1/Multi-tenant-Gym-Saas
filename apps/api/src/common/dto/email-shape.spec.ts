import { isAcceptableEmail, looksLikeEmail } from './email-shape';

const OLD_RULE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

describe('looksLikeEmail', () => {
  it.each([
    'ana@gym.com',
    'a@b.c',
    'first.last+tag@sub.example.co',
    'a@b..c',
    'a@.b.c',
    'a@b.c.',
  ])('accepts %s', (email) => {
    expect(looksLikeEmail(email)).toBe(true);
  });

  it.each([
    '',
    'ana',
    '@gym.com',
    'ana@',
    'ana@gym',
    'ana@.com',
    'ana@gym.',
    'ana@@gym.com',
    'a@b@c.com',
    'ana @gym.com',
    'ana@gym.com ',
    'ana@gy\tm.com',
    'ana@gym .com',
  ])('rejects %j', (email) => {
    expect(looksLikeEmail(email)).toBe(false);
  });

  it('matches the previous pattern on a spread of inputs', () => {
    const parts = ['a', '@', '.', ' ', 'b', '..', '@.', '.@'];
    for (const x of parts) for (const y of parts) for (const z of parts) for (const w of parts) {
      const value = x + y + z + w;
      expect([value, looksLikeEmail(value)]).toEqual([value, OLD_RULE.test(value)]);
    }
  });

  it('stays fast on long inputs built to slow a backtracking pattern', () => {
    const inputs = [
      'a@' + '.'.repeat(200_000),
      'a@' + 'a.'.repeat(100_000) + ' ',
      'a@' + 'a'.repeat(200_000) + '@',
      'a'.repeat(200_000) + '@' + 'b'.repeat(200_000),
      '@'.repeat(200_000),
    ];
    const start = Date.now();
    for (const input of inputs) looksLikeEmail(input);
    expect(Date.now() - start).toBeLessThan(200);
  });
});

describe('isAcceptableEmail', () => {
  it('accepts what the register form accepts', () => {
    expect(isAcceptableEmail('qa+member@example.com')).toBe(true);
    expect(isAcceptableEmail('first.last@gym.example.ph')).toBe(true);
  });

  it('refuses shapes @IsEmail refuses, and anything longer than the column', () => {
    expect(isAcceptableEmail('qa+dots@...example')).toBe(false);
    expect(isAcceptableEmail('a@b.c')).toBe(false);
    expect(isAcceptableEmail(`${'a'.repeat(250)}@example.com`)).toBe(false);
  });

  it('stays fast on a long hostile input', () => {
    const start = Date.now();
    expect(isAcceptableEmail(`${'a.'.repeat(100_000)}@${'b.'.repeat(100_000)}`)).toBe(false);
    expect(Date.now() - start).toBeLessThan(200);
  });
});
