import { applyDecorators } from '@nestjs/common';
import { Matches, MaxLength } from 'class-validator';

export const PHONE_MAX_LENGTH = 20;

/**
 * Digits, spaces, dashes and brackets, with an optional leading +, at most 20 characters. Same rule as the web
 * portal's phone inputs. Not a full number check: gyms take numbers in many local formats.
 */
export const PHONE_PATTERN = /^\+?[0-9 ()-]*$/;

/** DTO field validation for a phone number (combine with @IsOptional() where the field is optional). */
export const IsPhoneNumber = (): PropertyDecorator =>
  applyDecorators(
    Matches(PHONE_PATTERN, {
      message: '$property may contain only digits, spaces, dashes, brackets and a leading +',
    }),
    MaxLength(PHONE_MAX_LENGTH),
  );
