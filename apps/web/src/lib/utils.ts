export { cn } from '@gym-saas/ui/cn';

export function decodeJwt(token: string): Record<string, unknown> {
  const segment = token.split('.')[1];
  if (!segment) return {};
  const base64 = segment.replace(/-/g, '+').replace(/_/g, '/');
  try {
    // Works in both Node (Buffer) and Edge (atob)
    const json =
      typeof Buffer !== 'undefined'
        ? Buffer.from(base64, 'base64').toString('utf-8')
        : atob(base64);
    return JSON.parse(json);
  } catch {
    return {};
  }
}

export function isStaffToken(payload: Record<string, unknown>): boolean {
  const roles = (payload.roles as string[]) ?? [];
  return !roles.every((r) => r === 'MEMBER');
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Peso amount with thousands separators and two decimals, e.g. ₱1,500.00. Takes a string too: the API sends
 * Decimal columns (prices, amounts paid) as strings.
 */
export function formatPeso(amount: number | string): string {
  return `₱${Number(amount).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Turns an API enum value into a sentence-case label, e.g. PENDING_PAYMENT → "Pending payment". */
export function enumLabel(value: string): string {
  const text = value.replace(/_/g, ' ').toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}
