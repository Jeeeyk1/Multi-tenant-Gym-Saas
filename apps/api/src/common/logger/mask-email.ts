/**
 * An email in a form fit for logs: enough to tell two addresses apart while debugging, not enough to
 * read the address. `juan.cruz@example.com` → `j***@e***.com`. Logs should prefer ids.
 */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  if (at < 1) return '***';
  const domain = email.slice(at + 1);
  const dot = domain.lastIndexOf('.');
  const tld = dot > 0 ? domain.slice(dot) : '';
  return `${email[0]}***@${domain[0] ?? ''}***${tld}`;
}
