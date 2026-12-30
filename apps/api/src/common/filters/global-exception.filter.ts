import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Request, Response } from 'express';
import { DomainError } from '../errors/domain.error';
import { requestContext } from '../context/request-context';
import { reportServerError } from '../observability/sentry';
import { INVALID_ID_CODE } from '../pipes/uuid-param.pipe';

/** Code for a write refused by a unique constraint that no use case turned into its own error. */
export const DUPLICATE_RECORD_CODE = 'DUPLICATE_RECORD';

/**
 * A value the database column can't hold (Prisma P2000: too long for the column; P2020: out of range for its
 * type). DTO limits should refuse these first; this keeps one that slips through a 400, not a 500.
 */
export const VALUE_TOO_LARGE_CODE = 'VALUE_TOO_LARGE';
const VALUE_TOO_LARGE_PRISMA_CODES = new Set(['P2000', 'P2020']);

interface RequestUser {
  sub?: string;
  type?: string;
  gymId?: string;
  organizationId?: string;
}

/**
 * Catches all exceptions and maps them to a consistent JSON response shape.
 *
 * Priority:
 * 1. DomainError subclasses (NotFoundError, ForbiddenError, etc.)
 *    → mapped to their declared statusCode + code field
 * 2. NestJS HttpExceptions (thrown by guards, pipes, or controllers)
 *    → mapped to their HTTP status
 *    → their `code` when the body carries one (the ValidationPipe's VALIDATION_FAILED), else null
 * 3. A unique constraint violation (Prisma P2002), e.g. two requests racing to create the same row
 *    → 409 DUPLICATE_RECORD (the database refused the second one; nothing is wrong with the server)
 * 4. A value too long or too large for its column (Prisma P2000, P2020) → 400 VALUE_TOO_LARGE
 * 5. A value the column can't read, such as an id that isn't a UUID (Prisma P2023) → 400 INVALID_ID
 * 6. Everything else
 *    → 500 Internal Server Error (detail hidden from client)
 *
 * Response shape:
 * {
 *   statusCode: number,
 *   code:       string | null,   // machine-readable, from DomainError
 *   message:    string,
 *   details?:   object,          // structured data from DomainError.details, only when set
 *   path:       string,
 *   timestamp:  string
 * }
 */
@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let statusCode: number;
    let code: string | null = null;
    let message: string;
    let details: Record<string, unknown> | undefined;

    if (exception instanceof DomainError) {
      statusCode = exception.statusCode;
      code = exception.code;
      message = exception.message;
      details = exception.details;
    } else if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const res = exception.getResponse();
      const bodyCode = typeof res === 'object' ? (res as Record<string, unknown>).code : undefined;
      code = typeof bodyCode === 'string' ? bodyCode : null;
      message =
        typeof res === 'string'
          ? res
          : (res as Record<string, unknown>).message?.toString() ??
            exception.message;
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError && exception.code === 'P2002') {
      statusCode = HttpStatus.CONFLICT;
      code = DUPLICATE_RECORD_CODE;
      message = 'This record already exists';
    } else if (
      exception instanceof Prisma.PrismaClientKnownRequestError &&
      VALUE_TOO_LARGE_PRISMA_CODES.has(exception.code)
    ) {
      statusCode = HttpStatus.BAD_REQUEST;
      code = VALUE_TOO_LARGE_CODE;
      message = 'A value is too long or too large';
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError && exception.code === 'P2023') {
      // Routes take ids with UuidParamPipe; this keeps an id that reaches the database unchecked a 400, not a 500.
      statusCode = HttpStatus.BAD_REQUEST;
      code = INVALID_ID_CODE;
      message = 'The id in the address is not valid';
    } else {
      statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
      message = 'Internal server error';
    }

    // Log every failed request with the caller's identity/tenant so a user-reported
    // issue can be traced from the request id alone. 5xx include the stack; 4xx are
    // business/validation failures logged at warn. The request id is auto-prefixed by
    // RequestContextLogger, so it is not repeated here.
    const requestId = requestContext.getRequestId();
    const user = request.user as RequestUser | undefined;
    const who = user
      ? `user=${user.sub ?? '-'} type=${user.type ?? '-'} gym=${user.gymId ?? '-'} org=${user.organizationId ?? '-'}`
      : 'anon';
    const summary = `${request.method} ${request.url} → ${statusCode}${code ? ` ${code}` : ''} | ${who}`;

    if (statusCode >= 500) {
      this.logger.error(summary, exception instanceof Error ? exception.stack : String(exception));
      reportServerError(exception, {
        requestId,
        method: request.method,
        path: request.url,
        statusCode,
        userId: user?.sub,
        userType: user?.type,
        gymId: user?.gymId,
        organizationId: user?.organizationId,
      });
    } else {
      this.logger.warn(summary);
    }

    response.status(statusCode).json({
      statusCode,
      code,
      message,
      ...(details ? { details } : {}),
      requestId,
      path: request.url,
      timestamp: new Date().toISOString(),
    });
  }
}
