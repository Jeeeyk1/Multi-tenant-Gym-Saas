/**
 * File size limits that mirror the API's upload endpoints, so a file over the limit is refused with a clear
 * message before it is sent. The API stays the authority; keep these in step with it. The server-action body
 * limit in next.config.ts sits just above the largest of them.
 */

const MEGABYTE = 1024 * 1024;

/** POST /gyms/:gymId/profile/logo (gym.controller.ts FileInterceptor fileSize) */
export const LOGO_MAX_BYTES = 5 * MEGABYTE;

/** POST /gyms/:gymId/members/bulk-invite/validate (MAX_IMPORT_FILE_BYTES in spreadsheet-parser.ts) */
export const BULK_INVITE_MAX_BYTES = 5 * MEGABYTE;

/** Rounded up, so a file just over the limit never reads as equal to it. */
function formatMegabytes(bytes: number): string {
  return `${(Math.ceil((bytes / MEGABYTE) * 10) / 10).toLocaleString('en-US')} MB`;
}

/** e.g. "This file is 7.2 MB. The limit is 5 MB." */
export function fileTooLargeMessage(fileBytes: number, maxBytes: number): string {
  return `This file is ${formatMegabytes(fileBytes)}. The limit is ${formatMegabytes(maxBytes)}.`;
}
