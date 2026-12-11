import { maskEmail } from './mask-email';

describe('maskEmail', () => {
  it('keeps only the first letters and the top-level domain', () => {
    expect(maskEmail('juan.cruz@example.com')).toBe('j***@e***.com');
  });

  it('never returns the address for odd input', () => {
    expect(maskEmail('not-an-email')).toBe('***');
    expect(maskEmail('@example.com')).toBe('***');
  });
});
