/**
 * Whether a value has the shape of an email address: one `@`, no whitespace, something before the `@`,
 * and a domain with a dot that has characters on both sides. Same rule as `^[^\s@]+@[^\s@]+\.[^\s@]+$`,
 * checked without a backtracking pattern so the cost stays linear in the input length.
 */
export function looksLikeEmail(value: string): boolean {
  const at = value.indexOf('@');
  if (at < 1 || at !== value.lastIndexOf('@')) return false;
  if (/\s/.test(value)) return false;
  const domain = value.slice(at + 1);
  // The first dot after the domain's first character, which must not be its last character.
  const dot = domain.indexOf('.', 1);
  return dot !== -1 && dot < domain.length - 1;
}
