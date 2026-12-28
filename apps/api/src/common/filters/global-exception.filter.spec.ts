import { BadRequestException, HttpException, HttpStatus } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { GlobalExceptionFilter } from './global-exception.filter';
import { NotFoundError } from '../errors/not-found.error';
import { ForbiddenError } from '../errors/forbidden.error';
import { TooManyRequestsError } from '../errors/too-many-requests.error';
import type { ArgumentsHost } from '@nestjs/common';
import { reportServerError } from '../observability/sentry';

jest.mock('../observability/sentry', () => ({ reportServerError: jest.fn() }));

function buildHost(url = '/test', method = 'GET') {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const response = { status };
  const request = { url, method };
  return {
    host: {
      switchToHttp: () => ({
        getResponse: () => response,
        getRequest: () => request,
      }),
    } as unknown as ArgumentsHost,
    json,
    status,
  };
}

describe('GlobalExceptionFilter', () => {
  let filter: GlobalExceptionFilter;

  beforeEach(() => {
    filter = new GlobalExceptionFilter();
    jest.mocked(reportServerError).mockClear();
  });

  it('maps a DomainError (NotFoundError) to its status code and code field', () => {
    const { host, status, json } = buildHost();
    filter.catch(new NotFoundError('Item not found'), host);

    expect(status).toHaveBeenCalledWith(404);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 404,
        code: 'NOT_FOUND',
        message: 'Item not found',
      }),
    );
  });

  it('maps a DomainError (ForbiddenError) correctly', () => {
    const { host, status, json } = buildHost();
    filter.catch(new ForbiddenError('Access denied'), host);
    expect(status).toHaveBeenCalledWith(403);
    expect(json.mock.calls[0][0]).not.toHaveProperty('details');
  });

  it("passes a DomainError's details through for the client to format", () => {
    const { host, status, json } = buildHost();
    filter.catch(new TooManyRequestsError('Limit reached', 'MEMBER_AI_LIMIT_REACHED', { resetsAt: '2027-01-01T00:00:00.000Z' }), host);

    expect(status).toHaveBeenCalledWith(429);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'MEMBER_AI_LIMIT_REACHED', details: { resetsAt: '2027-01-01T00:00:00.000Z' } }),
    );
  });

  it('maps an HttpException to its status with null code', () => {
    const { host, status, json } = buildHost();
    filter.catch(new HttpException('Not found', HttpStatus.NOT_FOUND), host);

    expect(status).toHaveBeenCalledWith(404);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ code: null, statusCode: 404 }),
    );
  });

  it('maps a unique constraint violation (P2002) to 409 DUPLICATE_RECORD', () => {
    const { host, status, json } = buildHost();
    const err = new Prisma.PrismaClientKnownRequestError('Unique constraint failed on the fields: (`member_id`)', {
      code: 'P2002',
      clientVersion: 'test',
    });
    filter.catch(err, host);

    expect(status).toHaveBeenCalledWith(409);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 409, code: 'DUPLICATE_RECORD', message: 'This record already exists' }),
    );
  });

  it('maps a value the column cannot read, such as a malformed id (P2023), to 400 INVALID_ID', () => {
    const { host, status, json } = buildHost();
    const err = new Prisma.PrismaClientKnownRequestError('Inconsistent column data: Error creating UUID', {
      code: 'P2023',
      clientVersion: 'test',
    });
    filter.catch(err, host);

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 400, code: 'INVALID_ID' }));
  });

  it("passes the code from an HttpException's body (the validation pipe's VALIDATION_FAILED)", () => {
    const { host, status, json } = buildHost();
    filter.catch(
      new BadRequestException({ message: ['name must be shorter than or equal to 255 characters'], code: 'VALIDATION_FAILED' }),
      host,
    );

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
        code: 'VALIDATION_FAILED',
        message: 'name must be shorter than or equal to 255 characters',
      }),
    );
  });

  it.each(['P2000', 'P2020'])('maps a value the column cannot hold (%s) to 400 VALUE_TOO_LARGE', (prismaCode) => {
    const { host, status, json } = buildHost();
    filter.catch(new Prisma.PrismaClientKnownRequestError('value too long', { code: prismaCode, clientVersion: 'test' }), host);

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 400, code: 'VALUE_TOO_LARGE' }));
    expect(reportServerError).not.toHaveBeenCalled();
  });

  it('maps other Prisma errors to 500', () => {
    const { host, status } = buildHost();
    filter.catch(new Prisma.PrismaClientKnownRequestError('Record not found', { code: 'P2025', clientVersion: 'test' }), host);
    expect(status).toHaveBeenCalledWith(500);
  });

  it('maps unknown errors to 500 with null code', () => {
    const { host, status, json } = buildHost();
    filter.catch(new Error('Something unexpected'), host);

    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 500, code: null }),
    );
  });

  it('includes path and timestamp in the response', () => {
    const { host, json } = buildHost('/api/test');
    filter.catch(new NotFoundError('x'), host);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ path: '/api/test', timestamp: expect.any(String) }),
    );
  });

  it('reports 5xx errors to Sentry with the request context', () => {
    const { host } = buildHost('/api/v1/members?page=2', 'POST');
    const error = new Error('db down');
    filter.catch(error, host);

    expect(reportServerError).toHaveBeenCalledWith(
      error,
      expect.objectContaining({ method: 'POST', path: '/api/v1/members?page=2', statusCode: 500 }),
    );
  });

  it('does not report 4xx errors to Sentry', () => {
    const { host } = buildHost();
    filter.catch(new NotFoundError('x'), host);
    filter.catch(new HttpException('Bad', HttpStatus.BAD_REQUEST), host);

    expect(reportServerError).not.toHaveBeenCalled();
  });
});
