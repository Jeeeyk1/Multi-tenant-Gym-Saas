import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { UpdateGymSchedulesDto } from './update-gym-schedules.dto';

const messages = (schedules: object[]) =>
  validateSync(plainToInstance(UpdateGymSchedulesDto, { schedules }), { whitelist: true, forbidNonWhitelisted: true })
    .flatMap((e) => e.children ?? [])
    .flatMap((day) => day.children ?? [])
    .flatMap((field) => Object.values(field.constraints ?? {}));

describe('UpdateGymSchedulesDto times', () => {
  it('accepts HH:MM times, and none for a closed day', () => {
    expect(messages([{ dayOfWeek: 1, openTime: '00:00', closeTime: '23:59', isClosed: false }])).toEqual([]);
    expect(messages([{ dayOfWeek: 0, openTime: null, closeTime: null, isClosed: true }])).toEqual([]);
  });

  it('refuses a timestamp or another format with a clear message instead of failing on save', () => {
    expect(messages([{ dayOfWeek: 1, openTime: '1970-01-01T00:00:00.000Z', closeTime: '9pm', isClosed: false }])).toEqual([
      'openTime must be a 24-hour time as HH:MM',
      'closeTime must be a 24-hour time as HH:MM',
    ]);
  });

  it('takes at most one row per day of the week', () => {
    const eight = Array.from({ length: 8 }, (_, i) => ({ dayOfWeek: i % 7, isClosed: true }));
    expect(validateSync(plainToInstance(UpdateGymSchedulesDto, { schedules: eight })).map((e) => e.property)).toEqual(['schedules']);
  });
});
