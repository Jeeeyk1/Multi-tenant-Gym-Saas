/**
 * local-db.ts
 *
 * The local-only guard shared by the db/qa scripts. They create, wipe or delete accounts, so they must never touch
 * anything but a database on this machine.
 */

export const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

/**
 * True when every host the connection string can reach is local. pg lets ?host= and ?hostaddr= override the URL's
 * host, so those count too.
 */
export function isLocalDatabaseUrl(url: string): boolean {
  const parsed = new URL(url);
  const hosts = [parsed.hostname, ...parsed.searchParams.getAll('host'), ...parsed.searchParams.getAll('hostaddr')];
  return hosts.every((h) => LOCAL_HOSTS.has(h));
}

/** DATABASE_URL when it is set and local; otherwise throws with a message that is safe to print. */
export function localDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set.');
  if (!isLocalDatabaseUrl(url)) throw new Error('Refusing to run: DATABASE_URL is not a local database.');
  return url;
}
