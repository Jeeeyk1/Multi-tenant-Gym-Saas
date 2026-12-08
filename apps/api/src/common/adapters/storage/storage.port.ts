export interface UploadResult {
  url: string;
  publicId: string;
}

export interface StoragePort {
  uploadImage(
    buffer: Buffer,
    options: { folder?: string; publicId?: string },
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
