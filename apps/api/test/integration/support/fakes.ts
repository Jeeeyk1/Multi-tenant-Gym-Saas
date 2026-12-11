import { EmailService } from '../../../src/common/email/email.service';
import type { StoragePort, UploadResult } from '../../../src/common/adapters/storage/storage.port';
import type { AiProviderPort, AiResponse } from '../../../src/common/adapters/ai/ai-provider.port';
import type { VisionProviderPort } from '../../../src/common/adapters/ai/vision-provider.port';
import type { LlmPort } from '../../../src/modules/ai-insights/application/ports/llm.port';

export interface SentEmail {
  method: string;
  to: string;
  token?: string;
  opts: Record<string, unknown>;
}

/**
 * Records every email instead of sending it. Has one method per public EmailService method, so a new
 * email type is recorded too without changes here.
 */
export class FakeEmailService {
  readonly sent: SentEmail[] = [];

  constructor() {
    for (const name of Object.getOwnPropertyNames(EmailService.prototype)) {
      if (name === 'constructor' || name === 'send') continue;
      (this as unknown as Record<string, unknown>)[name] = async (opts: Record<string, unknown>) => {
        this.sent.push({
          method: name,
          to: String(opts?.to ?? ''),
          token: typeof opts?.token === 'string' ? opts.token : undefined,
          opts,
        });
        return true;
      };
    }
  }

  /** The token of the newest email of `method` sent to `to`. */
  lastToken(method: string, to: string): string {
    const email = [...this.sent].reverse().find((e) => e.method === method && e.to === to && e.token);
    if (!email?.token) throw new Error(`No ${method} email with a token was sent to ${to}`);
    return email.token;
  }

  /** Like lastToken, for emails sent in the background after the response (e.g. password reset). */
  async waitForToken(method: string, to: string, timeoutMs = 5_000): Promise<string> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      try {
        return this.lastToken(method, to);
      } catch (err) {
        if (Date.now() > deadline) throw err;
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
    }
  }
}

/** Storage that keeps nothing and never calls Cloudinary. */
export class FakeStorage implements StoragePort {
  readonly uploads: { folder?: string; bytes: number }[] = [];

  async uploadImage(buffer: Buffer, options: { folder?: string; publicId?: string }): Promise<UploadResult> {
    this.uploads.push({ folder: options.folder, bytes: buffer.length });
    const id = `${options.folder ?? 'uploads'}/${this.uploads.length}`;
    return { url: `https://res.cloudinary.com/integration-tests/image/upload/${id}.jpg`, publicId: id };
  }

  async deleteImage(): Promise<void> {}

  async deleteImageByUrl(): Promise<boolean> {
    return false;
  }

  async deleteImagesByPrefix(): Promise<number> {
    return 0;
  }

  /** The URL without query or fragment when it's one of this fake's uploads under an allowed folder, else null. */
  ownImageUrl(url: string, allowedFolders: string[]): string | null {
    const prefix = 'https://res.cloudinary.com/integration-tests/image/upload/';
    const clean = url.split(/[?#]/)[0];
    const ok = clean.startsWith(prefix) && allowedFolders.some((f) => clean.slice(prefix.length).startsWith(`${f}/`));
    return ok ? clean : null;
  }
}

const notAvailable = (): never => {
  throw new Error('AI providers are not available in the integration tests');
};

export const fakeAiProvider: AiProviderPort = {
  chat: async (): Promise<AiResponse> => notAvailable(),
  converse: async (): Promise<AiResponse> => notAvailable(),
};
export const fakeVisionProvider: VisionProviderPort = { analyseImage: async (): Promise<AiResponse> => notAvailable() };
export const fakeLlm: LlmPort = { complete: async () => notAvailable() };

/** Push notifications for badges: recorded, never sent to Expo. */
export class FakeBadgeNotifier {
  readonly calls: { memberId: string; badgeNames: string[] }[] = [];

  async notify(memberId: string, badgeNames: string[]): Promise<void> {
    this.calls.push({ memberId, badgeNames });
  }
}
