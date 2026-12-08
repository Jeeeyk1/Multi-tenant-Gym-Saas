export interface AiResponse {
  text: string;
  /** inputTokens + outputTokens. */
  tokensUsed: number;
  inputTokens: number;
  outputTokens: number;
  /** The model that answered, for pricing (see ai-pricing.ts). */
  model: string;
}

/** One turn of a multi-turn conversation. */
export interface AiChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface AiConversationRequest {
  /** Instructions and context. Kept apart from the turns so user text can't pose as instructions. */
  system: string;
  /** Oldest first; the last turn is the user's new message. */
  messages: AiChatTurn[];
  maxTokens: number;
  /** Abort the call after this long. The provider SDK's own default applies when omitted. */
  timeoutMs?: number;
}

export interface AiProviderPort {
  chat(prompt: string, maxTokens: number): Promise<AiResponse>;
  /** A system prompt plus a short conversation; returns the next assistant turn. */
  converse(request: AiConversationRequest): Promise<AiResponse>;
}

export const AI_PROVIDER_PORT = Symbol('AI_PROVIDER_PORT');
