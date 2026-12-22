import { Transform } from 'class-transformer';

/**
 * DTO field transform: trims a string (or each string in an array) before it is validated, so a value of only
 * spaces reaches `@IsNotEmpty()` as '' and is refused. Anything else passes through to the validator.
 */
export const TrimString = (): PropertyDecorator =>
  Transform(({ value }: { value: unknown }) => {
    if (typeof value === 'string') return value.trim();
    if (Array.isArray(value)) return value.map((item: unknown) => (typeof item === 'string' ? item.trim() : item));
    return value;
  });
