import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { SendMessageDto } from './send-message.dto';
import { SendMessageEventDto } from './chat-socket-events.dto';

function errors<T extends object>(cls: new () => T, body: object) {
  return validateSync(plainToInstance(cls, body) as object).map((e) => e.property);
}

const CONVERSATION_ID = '00000000-0000-4000-8000-000000000001';

describe('SendMessageDto', () => {
  it('trims the message', () => {
    expect(plainToInstance(SendMessageDto, { content: '  Hi all \n' }).content).toBe('Hi all');
    expect(errors(SendMessageDto, { content: 'Hi all' })).toEqual([]);
  });

  it('refuses a message of only whitespace, over REST and the socket', () => {
    expect(errors(SendMessageDto, { content: '   ' })).toEqual(['content']);
    expect(errors(SendMessageDto, { content: '\n\t ' })).toEqual(['content']);
    expect(errors(SendMessageEventDto, { conversationId: CONVERSATION_ID, content: '   ' })).toEqual(['content']);
  });

  it('limits a message to 4,000 characters', () => {
    expect(errors(SendMessageDto, { content: 'x'.repeat(4000) })).toEqual([]);
    expect(errors(SendMessageDto, { content: 'x'.repeat(4001) })).toEqual(['content']);
  });
});

describe('SendMessageEventDto', () => {
  it("accepts a seeded conversation id that isn't version 4, and refuses one that isn't UUID-shaped", () => {
    // The dev gym's General channel keeps its fixed seed id (BUG-0094).
    expect(errors(SendMessageEventDto, { conversationId: '00000000-0000-0000-0000-000000000008', content: 'Hi' })).toEqual([]);
    expect(errors(SendMessageEventDto, { conversationId: 'general', content: 'Hi' })).toEqual(['conversationId']);
  });
});
