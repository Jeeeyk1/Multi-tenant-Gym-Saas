import { plainToInstance } from 'class-transformer';
import { IsNotEmpty, IsString, validateSync } from 'class-validator';
import { TrimString } from './trim-string';

class NameDto {
  @TrimString()
  @IsString()
  @IsNotEmpty()
  name!: string;

  @TrimString()
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  tags: string[] = [];
}

const check = (body: object) => {
  const dto = plainToInstance(NameDto, body);
  return { dto, errors: validateSync(dto) };
};

describe('TrimString', () => {
  it('trims the value before it is validated', () => {
    const { dto, errors } = check({ name: '  Iron Gym  ', tags: [' a ', 'b'] });
    expect(errors).toHaveLength(0);
    expect(dto.name).toBe('Iron Gym');
    expect(dto.tags).toEqual(['a', 'b']);
  });

  it('refuses a value of only spaces', () => {
    expect(check({ name: '   ' }).errors.map((e) => e.property)).toEqual(['name']);
    expect(check({ name: 'ok', tags: ['  '] }).errors.map((e) => e.property)).toEqual(['tags']);
  });

  it('passes a non-string through to the validator', () => {
    expect(check({ name: 42 }).errors.map((e) => e.property)).toEqual(['name']);
  });
});
