import { ArgumentsHost, Catch, Logger } from '@nestjs/common';
import { BaseWsExceptionFilter, WsException } from '@nestjs/websockets';
import type { Socket } from 'socket.io';
import { DomainError } from '../../../../common/errors/domain.error';

export interface SocketErrorAck {
  error: string;
  message?: string;
}

/**
 * Errors thrown before a chat handler runs (validation pipe, guards such as the subscription lock) are
 * answered through the event's acknowledgement in the same `{ error, message }` shape the handlers use.
 * Without an acknowledgement callback, Nest's default `exception` event is emitted.
 */
@Catch()
export class SocketAckExceptionFilter extends BaseWsExceptionFilter {
  private readonly logger = new Logger(SocketAckExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ack = host.getArgs().find((arg, index) => index > 0 && typeof arg === 'function') as
      | ((body: SocketErrorAck) => void)
      | undefined;
    if (!ack) return super.catch(exception, host);

    const socket = host.switchToWs().getClient<Socket>();
    const body = toAck(exception);
    if (body.error === 'INTERNAL_ERROR') {
      this.logger.error(`socket=${socket.id} user=${socket.data?.user?.sub ?? '-'}`, exception instanceof Error ? exception.stack : String(exception));
    } else {
      this.logger.warn(`socket=${socket.id} user=${socket.data?.user?.sub ?? '-'} → ${body.error}`);
    }
    ack(body);
  }
}

function toAck(exception: unknown): SocketErrorAck {
  if (exception instanceof DomainError) return { error: exception.code, message: exception.message };
  if (exception instanceof WsException) {
    const err = exception.getError();
    if (typeof err === 'object' && err !== null && 'error' in err) return err as SocketErrorAck;
    return { error: 'BAD_REQUEST', message: String(err) };
  }
  return { error: 'INTERNAL_ERROR', message: 'Something went wrong' };
}
