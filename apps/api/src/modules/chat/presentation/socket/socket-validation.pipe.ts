import { ValidationError, ValidationPipe } from '@nestjs/common';
import { WsException } from '@nestjs/websockets';

export const SOCKET_VALIDATION_FAILED = 'VALIDATION_FAILED';

/** The REST validation settings for socket event payloads; a failure is acked as VALIDATION_FAILED. */
export function socketValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: (errors: ValidationError[]) =>
      new WsException({
        error: SOCKET_VALIDATION_FAILED,
        message: errors.flatMap((e) => Object.values(e.constraints ?? {})).join('; ') || 'Invalid payload',
      }),
  });
}
