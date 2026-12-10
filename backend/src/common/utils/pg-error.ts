/**
 * Postgres SQLSTATE of a database error, or undefined.
 *
 * drizzle-orm (>= 0.44) wraps driver errors in DrizzleQueryError and keeps the PostgresError
 * on `.cause`, so `err.code` is undefined at the top level. Walk the cause chain instead.
 */
export function pgErrorCode(err: unknown): string | undefined {
  let current: unknown = err;
  for (let depth = 0; depth < 4; depth++) {
    if (typeof current !== 'object' || current === null) return undefined;
    const { code, cause } = current as { code?: unknown; cause?: unknown };
    if (typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code)) return code;
    current = cause;
  }
  return undefined;
}
