import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary } from 'cloudinary';
import type { StoragePort, UploadResult } from './storage.port';

/** Letters, digits, "_" and "-" in "/"-separated segments: what our uploads produce. No dots, so no "..". */
const PUBLIC_ID_PATTERN = /^[A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+)*$/;
/** A prefix to delete by: at least two folders deep and ending in "/", so it can never match a whole top-level folder. */
const DELETE_PREFIX_PATTERN = /^[A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+)+\/$/;
/** delete_resources_by_prefix removes up to 1000 per call and says `partial` when more are left. */
const MAX_PREFIX_DELETE_ROUNDS = 10;

@Injectable()
export class CloudinaryAdapter implements StoragePort {
  private readonly logger = new Logger(CloudinaryAdapter.name);

  constructor(private readonly config: ConfigService) {
    cloudinary.config({
      cloud_name: this.config.get<string>('CLOUDINARY_CLOUD_NAME'),
      api_key: this.config.get<string>('CLOUDINARY_API_KEY'),
      api_secret: this.config.get<string>('CLOUDINARY_API_SECRET'),
    });
  }

  uploadImage(
    buffer: Buffer,
    options: { folder?: string; publicId?: string; maxSize?: number },
  ): Promise<UploadResult> {
    return new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          // The folder goes in the public id itself rather than `folder`: on accounts in dynamic folder mode `folder`
          // only sets the Media Library folder, and ownership checks and cleanup rely on the public id prefix.
          public_id: uploadPublicId(options.folder ?? 'gym-saas', options.publicId),
          resource_type: 'image',
          overwrite: true,
          // Size limit applied server-side so storage costs stay predictable.
          ...(options.maxSize && {
            transformation: [{ width: options.maxSize, height: options.maxSize, crop: 'limit' }],
          }),
        },
        (error, result) => {
          if (error) return reject(new Error(error.message));
          if (!result) return reject(new Error('Cloudinary returned no result'));
          resolve({ url: result.secure_url, publicId: result.public_id });
        },
      );
      stream.end(buffer);
    });
  }

  async deleteImage(publicId: string): Promise<void> {
    await cloudinary.uploader.destroy(publicId);
  }

  async deleteImageByUrl(url: string, allowedFolders: string[]): Promise<boolean> {
    const parts = this.ownParts(url, allowedFolders);
    if (!parts) return false;
    // destroy() reports "not found" in its result instead of throwing.
    const { result } = (await cloudinary.uploader.destroy(parts.publicId)) as { result?: string };
    return result === 'ok';
  }

  async deleteImagesByPrefix(prefix: string): Promise<number> {
    if (!DELETE_PREFIX_PATTERN.test(prefix)) throw new Error(`Refusing to delete by prefix "${prefix}"`);
    let deleted = 0;
    for (let round = 0; round < MAX_PREFIX_DELETE_ROUNDS; round++) {
      const res = (await cloudinary.api.delete_resources_by_prefix(prefix)) as {
        deleted?: Record<string, string>;
        partial?: boolean;
      };
      deleted += Object.values(res.deleted ?? {}).filter((status) => status === 'deleted').length;
      if (!res.partial) return deleted;
    }
    // Cloudinary still reports more under this prefix: say so rather than letting the caller log a clean success.
    this.logger.warn(`Delete by prefix stopped after ${MAX_PREFIX_DELETE_ROUNDS} rounds with images left: ${prefix}`);
    return deleted;
  }

  ownImageUrl(url: string, allowedFolders: string[]): string | null {
    const parts = this.ownParts(url, allowedFolders);
    return parts ? deliveryUrl(parts, this.cloudName()) : null;
  }

  private ownParts(url: string, allowedFolders: string[]): DeliveryUrlParts | null {
    const parts = parseDeliveryUrl(url, this.cloudName());
    return parts && isUnderFolder(parts.publicId, allowedFolders) ? parts : null;
  }

  private cloudName(): string {
    return this.config.get<string>('CLOUDINARY_CLOUD_NAME') ?? '';
  }
}

/** `folder/<publicId>`, or `folder/<random uuid>` when no id is given. */
export function uploadPublicId(folder: string, publicId?: string): string {
  return `${folder.replace(/\/+$/, '')}/${publicId ?? randomUUID()}`;
}

/** True when `publicId` sits inside one of the folders (a trailing slash is added, so "a/b" doesn't match "a/bc/x"). */
export function isUnderFolder(publicId: string, folders: string[]): boolean {
  return folders.some((folder) => publicId.startsWith(folder.replace(/\/?$/, '/')));
}

export interface DeliveryUrlParts {
  version: string | null;
  publicId: string;
  format: string | null;
}

/**
 * The parts of a delivery URL from our own account, e.g.
 * https://res.cloudinary.com/<cloud>/image/upload/v1712/gym-saas/prs/abc.jpg -> v1712, gym-saas/prs/abc, jpg.
 * Null for any other URL, and for a public id with anything but letters, digits, "_", "-" and "/".
 */
export function parseDeliveryUrl(url: string, cloudName: string): DeliveryUrlParts | null {
  if (!cloudName) return null;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' || parsed.hostname !== 'res.cloudinary.com') return null;
  // A non-default port or credentials never come from a URL we handed out.
  if (parsed.port !== '' || parsed.username !== '' || parsed.password !== '') return null;
  const prefix = `/${cloudName}/image/upload/`;
  if (!parsed.pathname.startsWith(prefix)) return null;
  const match = /^(?:v(\d+)\/)?(.+?)(?:\.([a-z0-9]+))?$/i.exec(parsed.pathname.slice(prefix.length));
  if (!match) return null;
  let publicId: string;
  try {
    publicId = decodeURIComponent(match[2]);
  } catch {
    return null; // a malformed escape such as %E0%A4
  }
  if (!PUBLIC_ID_PATTERN.test(publicId)) return null;
  return { version: match[1] ?? null, publicId, format: match[3]?.toLowerCase() ?? null };
}

/** The public id in one of our delivery URLs, or null. */
export function publicIdFromUrl(url: string, cloudName: string): string | null {
  return parseDeliveryUrl(url, cloudName)?.publicId ?? null;
}

/** The standard delivery URL for validated parts: no query or fragment from the client. */
export function deliveryUrl(parts: DeliveryUrlParts, cloudName: string): string {
  const version = parts.version ? `v${parts.version}/` : '';
  const format = parts.format ? `.${parts.format}` : '';
  return `https://res.cloudinary.com/${cloudName}/image/upload/${version}${parts.publicId}${format}`;
}
