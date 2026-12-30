import { plainToInstance, type ClassConstructor } from 'class-transformer';
import { validateSync, type ValidationError as FieldError } from 'class-validator';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { ISO_DATE_PATTERN } from '../../../../common/time/local-date';

export interface ToolCall {
  id: string;
  name: string;
  input: Record<string, unknown>;
}

export interface ToolContext {
  /** From the route, checked against the caller's token (assertGymAccess); never from the model. */
  gymId: string;
  caller: AuthenticatedUser;
  /** The gym's timezone (`gyms.timezone`), loaded once per question: "today", weeks and months are the gym's. */
  timeZone: string;
}

// Tool inputs come from the model, so every field is checked. Errors are fed back to the model.

/** A problem with what the model sent. Its message is safe to show the model; other errors are not. */
export class ToolInputError extends Error {}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new ToolInputError(`"${field}" is required`);
  }
  return value;
}

/** An id from another tool's result. `hint` says where to get it, e.g. "Use find_member to get the member_id." */
export function requireUuid(value: unknown, field: string, hint: string): string {
  const id = requireString(value, field).trim();
  if (!UUID_RE.test(id)) throw new ToolInputError(`"${field}" is not a valid id. ${hint}`);
  return id;
}

/** An optional calendar date (YYYY-MM-DD) that is a real day. */
export function optionalIsoDate(value: unknown, field: string): string | undefined {
  const date = optionalString(value)?.trim();
  if (date === undefined) return undefined;
  if (!ISO_DATE_PATTERN.test(date) || new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date) {
    throw new ToolInputError(`"${field}" must be a date in YYYY-MM-DD`);
  }
  return date;
}

export function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value : undefined;
}

export function requireNumber(value: unknown, field: string): number {
  const num = typeof value === 'string' ? Number(value) : value;
  if (typeof num !== 'number' || !Number.isFinite(num)) {
    throw new ToolInputError(`"${field}" must be a number`);
  }
  return num;
}

const fieldMessages = (errors: FieldError[]): string[] =>
  errors.flatMap((e) => [...Object.values(e.constraints ?? {}), ...fieldMessages(e.children ?? [])]);

/**
 * Checks an action's input with the same DTO, and the same options, as the REST route that does it (the global
 * ValidationPipe: whitelist, forbidNonWhitelisted, transform), and returns the transformed values.
 */
export function validateWithDto<T extends object>(dto: ClassConstructor<T>, input: Record<string, unknown>): T {
  const instance = plainToInstance(dto, input);
  const errors = validateSync(instance, { whitelist: true, forbidNonWhitelisted: true });
  if (errors.length > 0) throw new ToolInputError(fieldMessages(errors).join('; '));
  return instance;
}
