import { ArgumentsHost, BadRequestException } from '@nestjs/common';
import {
  DatabaseExceptionFilter,
  findPostgresErrorCode,
} from './database-exception.filter';

function httpHost() {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const host = {
    getType: () => 'http',
    switchToHttp: () => ({ getResponse: () => ({ status }) }),
  } as unknown as ArgumentsHost;
  return { host, status, json };
}

describe('DatabaseExceptionFilter', () => {
  it('finds the Postgres code inside a Drizzle-wrapped error', () => {
    const wrapped = Object.assign(new Error('Failed query'), {
      cause: { code: '22P02' },
    });
    expect(findPostgresErrorCode(wrapped)).toBe('22P02');
    expect(findPostgresErrorCode(new Error('plain'))).toBeUndefined();
    expect(findPostgresErrorCode({ code: 'EPIPE' })).toBeUndefined();
  });

  it('turns an invalid uuid (22P02) into 400 instead of 500', () => {
    const filter = new DatabaseExceptionFilter();
    const { host, status, json } = httpHost();
    filter.catch(
      Object.assign(new Error('Failed query'), { cause: { code: '22P02' } }),
      host,
    );
    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 400 }),
    );
  });

  it('turns unique / foreign-key violations into 409', () => {
    const filter = new DatabaseExceptionFilter();
    for (const code of ['23505', '23503']) {
      const { host, status } = httpHost();
      filter.catch({ cause: { code } }, host);
      expect(status).toHaveBeenCalledWith(409);
    }
  });

  it('delegates everything else to the default Nest handling', () => {
    const filter = new DatabaseExceptionFilter();
    const spy = jest
      .spyOn(Object.getPrototypeOf(DatabaseExceptionFilter.prototype), 'catch')
      .mockImplementation(() => undefined);
    const { host, status } = httpHost();
    const httpError = new BadRequestException('nope');
    filter.catch(httpError, host);
    expect(spy).toHaveBeenCalledWith(httpError, host);
    expect(status).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});
