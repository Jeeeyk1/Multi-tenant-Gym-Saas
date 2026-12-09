import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CoachPageQueryDto, RenameCoachConversationDto, SendCoachMessageDto } from './coach-chat.dto';

function errors<T extends object>(cls: new () => T, body: object) {
  return validateSync(plainToInstance(cls, body) as object).map((e) => e.property);
}

describe('coach chat DTOs', () => {
  it('takes a trimmed message of up to 1,000 characters', () => {
    expect(plainToInstance(SendCoachMessageDto, { message: '  Hi coach  ' }).message).toBe('Hi coach');
    expect(errors(SendCoachMessageDto, { message: 'x'.repeat(1000) })).toEqual([]);
    expect(errors(SendCoachMessageDto, { message: 'x'.repeat(1001) })).toEqual(['message']);
    expect(errors(SendCoachMessageDto, { message: '   ' })).toEqual(['message']);
    expect(errors(SendCoachMessageDto, {})).toEqual(['message']);
  });

  it('takes an optional conversation id, which must be a uuid', () => {
    expect(errors(SendCoachMessageDto, { message: 'hi', conversationId: '00000000-0000-4000-8000-000000000001' })).toEqual([]);
    expect(errors(SendCoachMessageDto, { message: 'hi', conversationId: 'abc' })).toEqual(['conversationId']);
  });

  it('limits titles to 60 characters and pages to 50', () => {
    expect(errors(RenameCoachConversationDto, { title: 'x'.repeat(61) })).toEqual(['title']);
    expect(errors(RenameCoachConversationDto, { title: '  ' })).toEqual(['title']);
    expect(errors(CoachPageQueryDto, { limit: '51' })).toEqual(['limit']);
    expect(errors(CoachPageQueryDto, { limit: '10' })).toEqual([]);
  });
});
