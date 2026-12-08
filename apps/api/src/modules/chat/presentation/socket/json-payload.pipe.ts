import { Injectable, PipeTransform } from '@nestjs/common';

/**
 * Some Socket.IO test clients (e.g. Hoppscotch) send event data as a JSON string rather than an object.
 * Parses those so validation sees the same shape either way; anything else passes through unchanged.
 */
@Injectable()
export class JsonPayloadPipe implements PipeTransform {
  transform(value: unknown): unknown {
    if (typeof value !== 'string') return value;
    try {
      return JSON.parse(value);
    } catch {
      return {};
    }
  }
}
