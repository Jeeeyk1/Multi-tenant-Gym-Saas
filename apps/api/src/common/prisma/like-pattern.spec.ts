import { literalLikeText } from './like-pattern';

describe('literalLikeText', () => {
  it('escapes the LIKE wildcards and the escape character', () => {
    expect(literalLikeText('_')).toBe('\\_');
    expect(literalLikeText('Q%')).toBe('Q\\%');
    expect(literalLikeText('a\\b')).toBe('a\\\\b');
  });

  it('leaves ordinary text alone', () => {
    expect(literalLikeText('Ana Cruz')).toBe('Ana Cruz');
    expect(literalLikeText('MBR-AB12')).toBe('MBR-AB12');
  });
});
