import Anthropic from '@anthropic-ai/sdk';
import type { AiConversationRequest, AiProviderPort, AiResponse } from './ai-provider.port';
import type { AiClientOptions } from './ai-client-options';

export class AnthropicProvider implements AiProviderPort {
  private readonly client: Anthropic;
  private readonly model: string;

  constructor(apiKey: string, baseURL: string, options: AiClientOptions, model = 'claude-sonnet-4-6') {
    // Timeout and no SDK retries on every call (see aiClientOptions).
    this.client = new Anthropic({ apiKey, baseURL, timeout: options.timeout, maxRetries: options.maxRetries });
    this.model = model;
  }

  async chat(prompt: string, maxTokens: number): Promise<AiResponse> {
    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: maxTokens,
      messages: [{ role: 'user', content: prompt }],
    });
    return this.toResponse(response);
  }

  async converse(request: AiConversationRequest): Promise<AiResponse> {
    const response = await this.client.messages.create(
      {
        model: this.model,
        max_tokens: request.maxTokens,
        system: request.system,
        messages: request.messages,
      },
      // A shorter timeout for this call; the client never retries (the caller shows a retry button).
      request.timeoutMs ? { timeout: request.timeoutMs } : undefined,
    );
    return this.toResponse(response);
  }

  private toResponse(response: Anthropic.Message): AiResponse {
    const text = response.content
      .filter((b) => b.type === 'text')
      .map((b) => (b as { type: 'text'; text: string }).text)
      .join('');

    return {
      text,
      tokensUsed: response.usage.input_tokens + response.usage.output_tokens,
      inputTokens: response.usage.input_tokens,
      outputTokens: response.usage.output_tokens,
      model: this.model,
    };
  }
}
