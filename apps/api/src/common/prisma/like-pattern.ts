/**
 * Text for a Prisma `contains` / `startsWith` / `endsWith` filter, matched literally.
 *
 * On PostgreSQL Prisma turns these filters into LIKE / ILIKE without escaping the pattern, so a search for
 * `_` or `%` would match everything. Backslash is LIKE's default escape character, so it is escaped first.
 */
export function literalLikeText(text: string): string {
  return text.replace(/[\\%_]/g, (char) => `\\${char}`);
}
