import { ArgumentsHost, Catch, HttpStatus } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { pgErrorCode } from '../utils/pg-error';

/**
 * Postgres errors caused by client input that services do not catch themselves.
 * Without this they surface as a generic 500 (e.g. a malformed UUID in a route param).
 */
const PG_ERROR_MAP: Record<
  string,
  { status: number; error: string; message: string }
> = {
  '22P02': {
    status: HttpStatus.BAD_REQUEST,
    error: 'Bad Request',
    message: 'Invalid value format (for example a malformed id)',
  },
  '22007': {
    status: HttpStatus.BAD_REQUEST,
    error: 'Bad Request',
    message: 'Invalid date/time value',
  },
  '22003': {
    status: HttpStatus.BAD_REQUEST,
    error: 'Bad Request',
    message: 'Numeric value out of range',
  },
  '23503': {
    status: HttpStatus.CONFLICT,
    error: 'Conflict',
    message: 'Referenced record does not exist or is still in use',
  },
  '23505': {
    status: HttpStatus.CONFLICT,
    error: 'Conflict',
    message: 'A record with the same unique value already exists',
  },
  '55P03': {
    status: HttpStatus.CONFLICT,
    error: 'Conflict',
    message: 'LOCK_CONTENTION',
  },
  '40001': {
    status: HttpStatus.CONFLICT,
    error: 'Conflict',
    message: 'CONCURRENT_MODIFICATION',
  },
};

/** Drizzle wraps driver errors (DrizzleQueryError.cause = PostgresError); walk the cause chain. */
export function findPostgresErrorCode(err: unknown): string | undefined {
  const code = pgErrorCode(err);
  return code && PG_ERROR_MAP[code] ? code : undefined;
}

interface JsonResponse {
  status(code: number): { json(body: unknown): void };
}

@Catch()
export class DatabaseExceptionFilter extends BaseExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const code = findPostgresErrorCode(exception);
    if (!code || host.getType() !== 'http') {
      return super.catch(exception, host);
    }
    const mapped = PG_ERROR_MAP[code];
    const response = host.switchToHttp().getResponse<JsonResponse>();
    response.status(mapped.status).json({
      statusCode: mapped.status,
      message: mapped.message,
      error: mapped.error,
    });
  }
}
