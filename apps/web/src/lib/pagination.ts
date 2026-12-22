import { redirect } from 'next/navigation';

/** The members and renewals-due lists refuse a higher page (`@Max(10_000)`); no portal list gets near it. */
const MAX_PAGE = 10_000;

/**
 * The page number in ?page=: 1 when it is missing, not a whole number or below 1, and at most the API's highest
 * page, so a far-off page still loads and `redirectPastLastPage` can send it to the last one.
 */
export function pageFromParam(value: string | undefined): number {
  const page = Number(value);
  if (!Number.isSafeInteger(page) || page < 1) return 1;
  return Math.min(page, MAX_PAGE);
}

/**
 * A stale link past the end (e.g. after renewing or removing the members on the last page) opens the last page
 * instead of an empty list with a footer like "51–29 of 29".
 */
export function redirectPastLastPage(
  page: number,
  meta: { total: number; totalPages: number } | null | undefined,
  hrefFor: (page: number) => string,
): void {
  if (meta && meta.total > 0 && page > meta.totalPages) redirect(hrefFor(meta.totalPages));
}
