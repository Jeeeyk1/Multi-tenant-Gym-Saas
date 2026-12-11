import { CallHandler, ExecutionContext, HttpStatus, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { HTTP_CODE_METADATA } from '@nestjs/common/constants';
import type { Request, Response } from 'express';
import { from, lastValueFrom, Observable } from 'rxjs';
import { RedisService } from '../redis/redis.service';
import { ConflictError, ValidationError } from '../errors';
import { IdempotencyErrorCode } from '../enums';
import type { AuthenticatedUser } from '../types/auth.types';

export const IDEMPOTENCY_HEADER = 'idempotency-key';
const KEY_PATTERN = /^[A-Za-z0-9_-]{8,128}$/;
/** How long a finished response is replayed for: longer than any client retry. */
const RESULT_TTL_SECONDS = 24 * 60 * 60;
/** How long a request counts as in progress: longer than the slowest AI call, short enough to recover from a crash. */
const IN_PROGRESS_TTL_SECONDS = 5 * 60;

type Stored = { state: 'in_progress' } | { state: 'done'; status: number; body: unknown };

/**
 * Makes a POST safe to retry. A client that sends an `Idempotency-Key` header gets the first request's response
 * replayed for any retry with the same key (per user and route), instead of a second meal log, AI request or action.
 * A retry while the first request is still running gets 409 IDEMPOTENCY_REQUEST_IN_PROGRESS. A failed request frees
 * its key, so a retry runs again. Requests without the header are untouched.
 *
 * Fails open: if Redis is down, the request runs as if no key was sent.
 */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  private readonly logger = new Logger(IdempotencyInterceptor.name);

  constructor(
    private readonly redis: RedisService,
    private readonly reflector: Reflector,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<Request>();
    const header = request.headers[IDEMPOTENCY_HEADER];
    if (header === undefined) return next.handle();
    const key = Array.isArray(header) ? header[0] : header;
    if (!KEY_PATTERN.test(key)) {
      throw new ValidationError('Idempotency-Key must be 8–128 letters, digits, "-" or "_".', IdempotencyErrorCode.IDEMPOTENCY_KEY_INVALID);
    }
    const user = request.user as AuthenticatedUser | undefined;
    // Scoped to the user and the exact path, so one user's key never touches another's request.
    const redisKey = `idem:${user?.sub ?? 'anon'}:${request.method}:${request.path}:${key}`;
    const status = this.reflector.get<number>(HTTP_CODE_METADATA, context.getHandler()) ?? HttpStatus.CREATED;
    return from(this.run(redisKey, status, context, next));
  }

  private async run(redisKey: string, status: number, context: ExecutionContext, next: CallHandler): Promise<unknown> {
    const client = this.redis.getClient();
    let claimed: string | null;
    try {
      claimed = await client.set(redisKey, JSON.stringify({ state: 'in_progress' } satisfies Stored), 'EX', IN_PROGRESS_TTL_SECONDS, 'NX');
    } catch (err) {
      this.logger.warn(`idempotency check skipped, Redis unavailable: ${String(err)}`);
      return lastValueFrom(next.handle(), { defaultValue: undefined });
    }

    if (!claimed) {
      const stored = await this.read(redisKey);
      if (stored?.state === 'done') {
        this.logger.log(`replayed ${redisKey.split(':').slice(2, 4).join(' ')}`);
        context.switchToHttp().getResponse<Response>().status(stored.status);
        return stored.body;
      }
      throw new ConflictError(
        'This request is still being processed. Try again in a moment.',
        IdempotencyErrorCode.IDEMPOTENCY_REQUEST_IN_PROGRESS,
      );
    }

    try {
      const body = await lastValueFrom(next.handle(), { defaultValue: undefined });
      await this.save(redisKey, { state: 'done', status, body });
      return body;
    } catch (err) {
      await this.release(redisKey);
      throw err;
    }
  }

  private async read(redisKey: string): Promise<Stored | null> {
    try {
      const raw = await this.redis.getClient().get(redisKey);
      return raw ? (JSON.parse(raw) as Stored) : null;
    } catch {
      return null;
    }
  }

  private async save(redisKey: string, value: Stored): Promise<void> {
    try {
      await this.redis.getClient().set(redisKey, JSON.stringify(value), 'EX', RESULT_TTL_SECONDS);
    } catch (err) {
      this.logger.warn(`idempotent response not stored: ${String(err)}`);
    }
  }

  private async release(redisKey: string): Promise<void> {
    try {
      await this.redis.getClient().del(redisKey);
    } catch (err) {
      this.logger.warn(`idempotency key not released: ${String(err)}`);
    }
  }
}
