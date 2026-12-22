import { BadRequestException, HttpException, ValidationPipe } from '@nestjs/common';
import type { ValidationError as ClassValidatorError } from 'class-validator';

/** Code for a request body, query or path value that failed DTO validation. */
export const VALIDATION_FAILED_CODE = 'VALIDATION_FAILED';

/**
 * The global ValidationPipe, with a machine-readable code on its 400: the response keeps the pipe's own
 * messages (e.g. "name must be shorter than or equal to 255 characters") and adds `code: VALIDATION_FAILED`,
 * so clients can tell a refused field from other 400s.
 */
export class AppValidationPipe extends ValidationPipe {
  override createExceptionFactory() {
    const base = super.createExceptionFactory();
    return (errors?: ClassValidatorError[]) => {
      const exception = base(errors) as HttpException;
      const response = exception.getResponse();
      const body = typeof response === 'string' ? { message: response } : (response as Record<string, unknown>);
      return new BadRequestException({ ...body, code: VALIDATION_FAILED_CODE });
    };
  }
}
