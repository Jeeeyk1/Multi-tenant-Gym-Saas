import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';
import { AnthropicProvider } from './anthropic.provider';
import { AnthropicVisionProvider } from './anthropic-vision.provider';
import { GroqProvider } from './groq.provider';

jest.mock('@anthropic-ai/sdk');
jest.mock('openai');

const options = { timeout: 20_000, maxRetries: 0 as const };

describe('AI provider clients', () => {
  beforeEach(() => jest.clearAllMocks());

  it('Groq: configured base URL, timeout and no retries', () => {
    new GroqProvider('key', 'https://groq.example/v1', options);
    expect(OpenAI).toHaveBeenCalledWith({ apiKey: 'key', baseURL: 'https://groq.example/v1', timeout: 20_000, maxRetries: 0 });
  });

  it('Anthropic text and vision: configured base URL, timeout and no retries', () => {
    new AnthropicProvider('key', 'https://anthropic.example', options);
    new AnthropicVisionProvider('key', 'https://anthropic.example', options);
    expect(Anthropic).toHaveBeenNthCalledWith(1, { apiKey: 'key', baseURL: 'https://anthropic.example', timeout: 20_000, maxRetries: 0 });
    expect(Anthropic).toHaveBeenNthCalledWith(2, { apiKey: 'key', baseURL: 'https://anthropic.example', timeout: 20_000, maxRetries: 0 });
  });
});
