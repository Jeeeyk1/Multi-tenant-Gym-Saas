// Community channel rules. General (the default channel) is where every member is; the rest are added by staff.

export const CHANNEL_NAME_MIN = 2;
export const CHANNEL_NAME_MAX = 40;
export const CHANNEL_DESCRIPTION_MAX = 200;
/** Active (not archived) channels per gym, General included. Keeps the browse list usable. */
export const MAX_ACTIVE_CHANNELS = 50;

/** Trims and collapses inner whitespace, so "  Run   club " and "Run club" are the same name. */
export function normaliseChannelName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

export function isValidChannelName(name: string): boolean {
  return name.length >= CHANNEL_NAME_MIN && name.length <= CHANNEL_NAME_MAX;
}

/** An empty description is stored as none. */
export function normaliseChannelDescription(description: string | null | undefined): string | null {
  const trimmed = description?.trim();
  return trimmed ? trimmed : null;
}

/** The name new gyms' default channel gets (staff can rename it). */
export const DEFAULT_CHANNEL_NAME = 'General';
