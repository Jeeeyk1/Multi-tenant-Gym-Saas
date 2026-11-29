/** Turns an API enum value into a sentence-case label, e.g. PENDING_PAYMENT → "Pending payment". */
export function enumLabel(value: string): string {
  const text = value.replace(/_/g, ' ').toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}
