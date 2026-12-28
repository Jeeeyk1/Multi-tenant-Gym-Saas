import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AI_PROVIDER_PORT } from './ai-provider.port';
import { GroqProvider, type ReasoningEffort } from './groq.provider';
import { AnthropicProvider } from './anthropic.provider';
import { aiClientOptions } from './ai-client-options';

@Module({
  providers: [
    {
      provide: AI_PROVIDER_PORT,
      inject: [ConfigService],
      useFactory: (config: ConfigService): GroqProvider | AnthropicProvider => {
        const provider = config.get<string>('AI_PROVIDER', 'groq');
        // Falls back to empty string — first real AI call will throw an auth error
        // which is the correct behaviour when AI_API_KEY is not configured.
        const apiKey = config.get<string>('AI_API_KEY', '');
        const model = config.get<string>('AI_MODEL');
        // AI_BASE_URL defaults per provider in the config schema (app.module.ts).
        const baseURL = config.getOrThrow<string>('AI_BASE_URL');
        const options = aiClientOptions(config);

        if (provider === 'anthropic') {
          return new AnthropicProvider(apiKey, baseURL, options, model);
        }

        // Default: Groq (OpenAI-compatible)
        const reasoningEffort = config.get<ReasoningEffort>('AI_REASONING_EFFORT', 'low');
        return new GroqProvider(apiKey, baseURL, options, model, reasoningEffort);
      },
    },
  ],
  exports: [AI_PROVIDER_PORT],
})
export class AiProviderModule {}
