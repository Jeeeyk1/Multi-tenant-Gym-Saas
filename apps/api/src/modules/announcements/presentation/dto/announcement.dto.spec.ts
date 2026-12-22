import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CreateAnnouncementDto } from './create-announcement.dto';
import { UpdateAnnouncementDto } from './update-announcement.dto';

const errors = (dto: new () => object, body: object) =>
  validateSync(plainToInstance(dto, body), { whitelist: true, forbidNonWhitelisted: true }).map((e) => e.property);

describe('announcement DTO limits', () => {
  it('accepts a 200-character title and 10,000 characters of content', () => {
    const body = { title: 't'.repeat(200), content: 'c'.repeat(10_000) };
    expect(errors(CreateAnnouncementDto, body)).toEqual([]);
    expect(errors(UpdateAnnouncementDto, body)).toEqual([]);
  });

  it('refuses a longer title or content', () => {
    expect(errors(CreateAnnouncementDto, { title: 't'.repeat(303), content: 'ok' })).toEqual(['title']);
    expect(errors(CreateAnnouncementDto, { title: 'ok', content: 'c'.repeat(10_001) })).toEqual(['content']);
    expect(errors(UpdateAnnouncementDto, { title: 't'.repeat(201) })).toEqual(['title']);
  });
});
