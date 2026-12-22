import { BadRequestException } from '@nestjs/common';
import { INVALID_ID_CODE, UuidParamPipe } from './uuid-param.pipe';

describe('UuidParamPipe', () => {
  const pipe = new UuidParamPipe();
  const meta = { type: 'param' as const, data: 'id' };

  it.each(['abc', '', '00000000-0000-0000-0000-00000000000', "1' OR '1'='1"])('answers 400 INVALID_ID for %j', async (value) => {
    const error = await pipe.transform(value, meta).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BadRequestException);
    expect((error as BadRequestException).getResponse()).toMatchObject({ code: INVALID_ID_CODE });
  });

  it('passes any UUID through, including the nil UUID', async () => {
    await expect(pipe.transform('00000000-0000-0000-0000-000000000000', meta)).resolves.toBe('00000000-0000-0000-0000-000000000000');
    await expect(pipe.transform('7F1C2A8E-3B4D-4C5E-8F6A-1B2C3D4E5F60', meta)).resolves.toBe('7F1C2A8E-3B4D-4C5E-8F6A-1B2C3D4E5F60');
  });
});
