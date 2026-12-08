import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { decodeMfaKey } from '../../../../config/mfa.config';

const ALGORITHM = 'aes-256-gcm';
const VERSION = 'v1';
const IV_BYTES = 12;

/**
 * Encrypts admin TOTP secrets at rest with AES-256-GCM. Stored as
 * `v1:<iv>:<auth tag>:<ciphertext>` (base64 parts), so the format can change later.
 */
@Injectable()
export class MfaSecretCipher {
  constructor(private readonly config: ConfigService) {}

  encrypt(plain: string): string {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, this.key(), iv);
    const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    return [VERSION, iv.toString('base64'), cipher.getAuthTag().toString('base64'), data.toString('base64')].join(':');
  }

  decrypt(stored: string): string {
    const [version, iv, tag, data] = stored.split(':');
    if (version !== VERSION || !iv || !tag || !data) throw new Error('Unrecognised MFA secret format');
    const decipher = createDecipheriv(ALGORITHM, this.key(), Buffer.from(iv, 'base64'));
    decipher.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8');
  }

  private key(): Buffer {
    return decodeMfaKey(this.config.getOrThrow<string>('mfa.encryptionKey'));
  }
}
