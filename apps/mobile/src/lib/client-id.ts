/**
 * A random RFC 4122 version 4 UUID.
 *
 * Used for ids that only need to be unique within one member's own data, such as the clientSessionId that makes a
 * workout save safe to retry (the API looks it up per member). Hermes has no Web Crypto, so this uses Math.random;
 * don't use it for anything secret or guessable-sensitive.
 */
export function randomUuidV4(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const r = Math.floor(Math.random() * 16);
    const v = char === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}
