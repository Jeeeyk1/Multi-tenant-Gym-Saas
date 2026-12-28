import OpenAI from 'openai';
import type { AiConversationRequest, AiProviderPort, AiResponse } from './ai-provider.port';
import type { AiClientOptions } from './ai-client-options';

export type ReasoningEffort = 'low' | 'medium' | 'high';

export class GroqProvider implements AiProviderPort {
  private readonly client: OpenAI;
  private readonly model: string;
  private readonly reasoningEffort: ReasoningEffort;

  constructor(
    apiKey: string,
    baseURL: string,
    options: AiClientOptions,
    model = 'openai/gpt-oss-120b',
    reasoningEffort: ReasoningEffort = 'low',
  ) {
    // Timeout and no SDK retries on every call (see aiClientOptions).
    this.client = new OpenAI({ apiKey, baseURL, timeout: options.timeout, maxRetries: options.maxRetries });
    this.model = model;
    this.reasoningEffort = reasoningEffort;
  }

  /**
   * gpt-oss models reason before answering, and those tokens count against max_tokens.
   * At the default effort a meal plan used 1,498 of 1,500 tokens reasoning and came back
   * empty; low effort answers in about a third of the tokens.
   */
  private reasoningOptions(): { reasoning_effort?: ReasoningEffort } {
    return this.model.includes('gpt-oss') ? { reasoning_effort: this.reasoningEffort } : {};
  }

  async chat(prompt: string, maxTokens: number): Promise<AiResponse> {
    const response = await this.client.chat.completions.create({
      model: this.model,
      max_tokens: maxTokens,
      messages: [{ role: 'user', content: prompt }],
      ...this.reasoningOptions(),
    });
    return this.toResponse(response);
  }

  async converse(request: AiConversationRequest): Promise<AiResponse> {
    const response = await this.client.chat.completions.create(
      {
        model: this.model,
        max_tokens: request.maxTokens,
        messages: [{ role: 'system', content: request.system }, ...request.messages],
        ...this.reasoningOptions(),
      },
      // A shorter timeout for this call; the client never retries (the caller shows a retry button).
      request.timeoutMs ? { timeout: request.timeoutMs } : undefined,
    );
    return this.toResponse(response);
  }

  private toResponse(response: OpenAI.Chat.Completions.ChatCompletion): AiResponse {
    return {
      text: response.choices[0]?.message?.content ?? '',
      tokensUsed: response.usage?.total_tokens ?? 0,
      inputTokens: response.usage?.prompt_tokens ?? 0,
      outputTokens: response.usage?.completion_tokens ?? 0,
      model: this.model,
    };
  }
}
