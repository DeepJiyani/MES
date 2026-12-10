import { pgErrorCode } from './pg-error';

describe('pgErrorCode', () => {
  it('reads the SQLSTATE from a Drizzle-wrapped error (DrizzleQueryError.cause)', () => {
    const wrapped = Object.assign(new Error('Failed query: insert ...'), {
      cause: Object.assign(new Error('duplicate key'), { code: '23505' }),
    });
    expect(pgErrorCode(wrapped)).toBe('23505');
  });

  it('still reads a top-level driver error', () => {
    expect(pgErrorCode({ code: '55P03' })).toBe('55P03');
  });

  it('ignores non-SQLSTATE codes and non-errors', () => {
    expect(pgErrorCode({ code: 'ECONNREFUSED' })).toBeUndefined();
    expect(pgErrorCode(new Error('plain'))).toBeUndefined();
    expect(pgErrorCode(undefined)).toBeUndefined();
    expect(pgErrorCode('23505')).toBeUndefined();
  });
});
