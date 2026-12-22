import { BadRequestException } from '@nestjs/common';
import { IsString, MaxLength } from 'class-validator';
import { AppValidationPipe, VALIDATION_FAILED_CODE } from './app-validation.pipe';

class NameDto {
  @IsString()
  @MaxLength(5)
  name!: string;
}

describe('AppValidationPipe', () => {
  const pipe = new AppValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });

  it('answers 400 VALIDATION_FAILED with the validator messages', async () => {
    const error = await pipe
      .transform({ name: 'too long' }, { type: 'body', metatype: NameDto })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(BadRequestException);
    expect((error as BadRequestException).getResponse()).toMatchObject({
      statusCode: 400,
      code: VALIDATION_FAILED_CODE,
      message: ['name must be shorter than or equal to 5 characters'],
    });
  });

  it('passes a valid body through', async () => {
    await expect(pipe.transform({ name: 'ok' }, { type: 'body', metatype: NameDto })).resolves.toEqual({ name: 'ok' });
  });
});
