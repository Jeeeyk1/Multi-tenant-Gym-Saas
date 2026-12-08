import { ImageFormat } from '../enums';
import { detectImageFormat, ImageFilePipe, imageMimeFilter, LOGO_FORMATS, PHOTO_FORMATS } from './image-file';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]);
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0x24, 0, 0, 0]), Buffer.from('WEBPVP8 ')]);
const HEIC = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypheic'), Buffer.from([0, 0, 0, 0])]);
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
const file = (buffer: Buffer, mimetype = 'image/jpeg') => ({ buffer, mimetype }) as Express.Multer.File;

describe('detectImageFormat', () => {
  it.each([
    [JPEG, ImageFormat.JPEG],
    [PNG, ImageFormat.PNG],
    [WEBP, ImageFormat.WEBP],
    [HEIC, ImageFormat.HEIC],
  ])('recognises the format from the first bytes', (buffer, format) => {
    expect(detectImageFormat(buffer)).toBe(format);
  });

  it('recognises nothing in SVG, text or a truncated file', () => {
    expect(detectImageFormat(SVG)).toBeNull();
    expect(detectImageFormat(Buffer.from('hello world, not an image'))).toBeNull();
    expect(detectImageFormat(Buffer.from([0xff, 0xd8]))).toBeNull();
  });
});

describe('ImageFilePipe', () => {
  it('passes an accepted image through', () => {
    const f = file(PNG, 'image/png');
    expect(new ImageFilePipe(LOGO_FORMATS).transform(f)).toBe(f);
  });

  it('refuses content that is not an accepted image, whatever type the client declared', () => {
    expect(() => new ImageFilePipe(PHOTO_FORMATS).transform(file(SVG, 'image/jpeg'))).toThrow(
      expect.objectContaining({ statusCode: 400, code: 'UNSUPPORTED_IMAGE' }),
    );
    expect(() => new ImageFilePipe(LOGO_FORMATS).transform(file(HEIC, 'image/heic'))).toThrow(
      expect.objectContaining({ code: 'UNSUPPORTED_IMAGE' }),
    );
  });

  it('refuses a missing or empty file', () => {
    expect(() => new ImageFilePipe(PHOTO_FORMATS).transform(undefined)).toThrow(expect.objectContaining({ statusCode: 400 }));
    expect(() => new ImageFilePipe(PHOTO_FORMATS).transform(file(Buffer.alloc(0)))).toThrow(expect.objectContaining({ statusCode: 400 }));
  });
});

describe('imageMimeFilter', () => {
  const run = (mimetype: string) => {
    const cb = jest.fn();
    imageMimeFilter(LOGO_FORMATS)({} as never, { mimetype } as Express.Multer.File, cb);
    return cb.mock.calls[0];
  };

  it('accepts the declared types of the allowed formats', () => {
    expect(run('image/png')).toEqual([null, true]);
    expect(run('IMAGE/JPEG')).toEqual([null, true]);
  });

  it('refuses SVG and anything else', () => {
    expect(run('image/svg+xml')).toEqual([expect.objectContaining({ code: 'UNSUPPORTED_IMAGE' }), false]);
    expect(run('text/html')[1]).toBe(false);
  });
});
