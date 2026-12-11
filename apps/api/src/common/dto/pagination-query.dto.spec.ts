import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { LimitQueryDto, PageQueryDto } from './pagination-query.dto';

const errors = async (Dto: new () => object, query: object) =>
  (await validate(plainToInstance(Dto, query))).map((e) => e.property);

describe('pagination query DTOs', () => {
  it('accepts whole numbers in range and nothing at all', async () => {
    expect(await errors(PageQueryDto, {})).toEqual([]);
    expect(await errors(PageQueryDto, { page: '2', limit: '50' })).toEqual([]);
    expect(await errors(LimitQueryDto, { limit: '200' })).toEqual([]);
  });

  it.each([['abc'], ['-1'], ['0'], ['1.5'], ['101']])('refuses page/limit %p', async (value) => {
    expect(await errors(PageQueryDto, { limit: value })).toEqual(['limit']);
  });

  it('caps the recent-items limit at 200', async () => {
    expect(await errors(LimitQueryDto, { limit: '201' })).toEqual(['limit']);
    expect(await errors(LimitQueryDto, { limit: 'NaN' })).toEqual(['limit']);
  });
});
