import { uuid } from 'expo-modules-core';

/**
 * A random RFC 4122 version 4 UUID from the platform's secure generator (Expo's native uuid, already in the app).
 *
 * Used for ids that only need to be unique within one member's own data, such as the clientSessionId that makes a
 * workout save safe to retry (the API looks it up per member).
 */
export function randomUuidV4(): string {
  return uuid.v4();
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** True for a UUID-shaped string, e.g. to skip a request the API would reject with a 400. */
export function isUuid(value: string | undefined): value is string {
  return Boolean(value && UUID_PATTERN.test(value));
}
