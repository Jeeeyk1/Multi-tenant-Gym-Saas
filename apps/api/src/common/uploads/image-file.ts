import { Injectable, PipeTransform } from '@nestjs/common';
import type { Request } from 'express';
import { DomainError } from '../errors/domain.error';
import { ImageFormat } from '../enums';

export class UnsupportedImageError extends DomainError {
  readonly statusCode = 400;

  constructor(message: string) {
    super(message, 'UNSUPPORTED_IMAGE');
  }
}

/** Photos from the phone camera or library. */
export const PHOTO_FORMATS: readonly ImageFormat[] = [ImageFormat.JPEG, ImageFormat.PNG, ImageFormat.WEBP, ImageFormat.HEIC];
/** Gym logos, uploaded from the web app. */
export const LOGO_FORMATS: readonly ImageFormat[] = [ImageFormat.JPEG, ImageFormat.PNG, ImageFormat.WEBP];

const MIME_TYPES: Record<ImageFormat, readonly string[]> = {
  [ImageFormat.JPEG]: ['image/jpeg', 'image/jpg', 'image/pjpeg'],
  [ImageFormat.PNG]: ['image/png'],
  [ImageFormat.WEBP]: ['image/webp'],
  [ImageFormat.HEIC]: ['image/heic', 'image/heif'],
};

/** ISO base media brands of HEIC/HEIF still images. */
const HEIF_BRANDS = new Set(['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx', 'mif1', 'msf1']);

/** The image format from the file's first bytes, or null when it is none of the accepted ones. */
export function detectImageFormat(buffer: Buffer): ImageFormat | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return ImageFormat.JPEG;
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return ImageFormat.PNG;
  }
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') {
    return ImageFormat.WEBP;
  }
  if (buffer.length >= 12 && buffer.toString('ascii', 4, 8) === 'ftyp' && HEIF_BRANDS.has(buffer.toString('ascii', 8, 12))) {
    return ImageFormat.HEIC;
  }
  return null;
}

/**
 * Multer `fileFilter`: refuses a file whose declared type is not one of `formats` before it is read.
 * The declared type comes from the client, so ImageFilePipe checks the content as well.
 */
export function imageMimeFilter(formats: readonly ImageFormat[]) {
  const allowed = new Set(formats.flatMap((f) => MIME_TYPES[f]));
  return (_req: Request, file: Express.Multer.File, cb: (error: Error | null, accept: boolean) => void) => {
    if (!allowed.has(file.mimetype.toLowerCase())) {
      return cb(new UnsupportedImageError(`Only ${formats.join(', ')} images are allowed`), false);
    }
    cb(null, true);
  };
}

/** `@UploadedFile(new ImageFilePipe(formats))`: the file is required and its bytes must be one of `formats`. */
@Injectable()
export class ImageFilePipe implements PipeTransform<Express.Multer.File | undefined, Express.Multer.File> {
  constructor(private readonly formats: readonly ImageFormat[]) {}

  transform(file: Express.Multer.File | undefined): Express.Multer.File {
    if (!file?.buffer?.length) throw new UnsupportedImageError('An image file is required');
    const format = detectImageFormat(file.buffer);
    if (!format || !this.formats.includes(format)) {
      throw new UnsupportedImageError(`Only ${this.formats.join(', ')} images are allowed`);
    }
    return file;
  }
}
