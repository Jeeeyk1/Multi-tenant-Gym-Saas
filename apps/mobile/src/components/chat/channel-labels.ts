const MAX_UNREAD_SHOWN = 99;

export function memberCountLabel(count: number): string {
  return count === 1 ? '1 member' : `${count} members`;
}

export function unreadBadgeLabel(count: number): string {
  return count > MAX_UNREAD_SHOWN ? `${MAX_UNREAD_SHOWN}+` : String(count);
}
