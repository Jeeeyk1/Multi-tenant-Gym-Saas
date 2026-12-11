import { isSingleEmoji } from './reaction-rules';

describe('isSingleEmoji', () => {
  it.each(['👍', '❤️', '👍🏽', '👨‍👩‍👧', '🇵🇭', '1️⃣', '🔥'])('accepts %s', (emoji) => {
    expect(isSingleEmoji(emoji)).toBe(true);
  });

  it.each(['', 'a', 'ok', '👍👍', '👍a', '#', ' 👍', '<b>'])('refuses %p', (value) => {
    expect(isSingleEmoji(value)).toBe(false);
  });
});
