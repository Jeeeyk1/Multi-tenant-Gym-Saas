import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CalendarMonthQueryDto } from './calendar-month-query.dto';

const valid = (month: string) => validateSync(plainToInstance(CalendarMonthQueryDto, { month })).length === 0;

describe('CalendarMonthQueryDto', () => {
  it('accepts YYYY-MM', () => {
    expect(valid('2026-12')).toBe(true);
    expect(valid('1999-01')).toBe(true);
  });

  it.each(['0000-01', '2026-13', '2026-00', '2026-1', '26-12', '2026-12-01'])('rejects %s', (month) => {
    expect(valid(month)).toBe(false);
  });
});
