export interface UploadResult {
  url: string;
  publicId: string;
}

/** Longest side, in pixels, kept for a gym logo. */
export const LOGO_MAX_SIZE = 400;
/** Longest side, in pixels, kept for meal and PR photos: enough for the AI estimate and for viewing full screen. */
export const PHOTO_MAX_SIZE = 1600;

export interface StoragePort {
  /** `maxSize` scales the image down, keeping its proportions, so neither side is longer; it never scales up. */
  uploadImage(
    buffer: Buffer,
    options: { folder?: string; publicId?: string; maxSize?: number },
  ): Promise<UploadResult>;
  deleteImage(publicId: string): Promise<void>;
  /**
   * Deletes an image by the URL we stored, only if it's in our account and under one of
   * `allowedFolders` (URLs come from clients, so this keeps one person from deleting another's
   * file or a gym logo). Returns false when it deleted nothing.
   */
  deleteImageByUrl(url: string, allowedFolders: string[]): Promise<boolean>;
  /**
   * Deletes every image whose public id starts with `prefix` (e.g. "members/<id>/"). Must be at least two
   * folders deep and end in "/". Returns how many were deleted.
   */
  deleteImagesByPrefix(prefix: string): Promise<number>;
  /**
   * When `url` is an https delivery URL from our account under one of `allowedFolders`, the same image's
   * standard URL rebuilt from its public id (client query and fragment dropped). Otherwise null, including
   * for a URL with credentials or a non-default port.
   */
  ownImageUrl(url: string, allowedFolders: string[]): string | null;
}

export const STORAGE_PORT = Symbol('STORAGE_PORT');
