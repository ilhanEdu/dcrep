/**
 * At-rest encryption for admin-supplied API keys (BYOK). AES-256-GCM with a
 * platform-wide key from CREDENTIAL_ENCRYPTION_KEY (32 bytes, hex or base64).
 *
 * Web encrypts on save; the bot decrypts on use. Without the env key, saving
 * BYOK credentials is refused and existing ones can't be decrypted — the
 * judge then falls back to the platform provider, never to plaintext storage.
 */

import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const ALGO = 'aes-256-gcm';
const PREFIX = 'enc:v1:';

function loadKey(): Buffer | null {
  const raw = (process.env.CREDENTIAL_ENCRYPTION_KEY ?? '').trim();
  if (!raw) return null;
  try {
    if (/^[0-9a-fA-F]{64}$/.test(raw)) return Buffer.from(raw, 'hex');
    const b64 = Buffer.from(raw, 'base64');
    if (b64.length === 32) return b64;
  } catch {
    /* fall through */
  }
  return null;
}

export function credentialEncryptionAvailable(): boolean {
  return loadKey() !== null;
}

/** Encrypt a secret → `enc:v1:<iv>:<tag>:<ciphertext>` (all base64). */
export function encryptCredential(plaintext: string): string {
  const key = loadKey();
  if (!key) {
    throw new Error(
      'CREDENTIAL_ENCRYPTION_KEY is not set (or not 32 bytes) — cannot store API keys.',
    );
  }
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGO, key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString('base64')}:${tag.toString('base64')}:${ciphertext.toString('base64')}`;
}

/** Decrypt; returns null on any failure (missing key, tamper, bad format). */
export function decryptCredential(stored: string): string | null {
  const key = loadKey();
  if (!key || !stored.startsWith(PREFIX)) return null;
  try {
    const [ivB64, tagB64, dataB64] = stored.slice(PREFIX.length).split(':');
    if (!ivB64 || !tagB64 || !dataB64) return null;
    const decipher = createDecipheriv(ALGO, key, Buffer.from(ivB64, 'base64'));
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    return Buffer.concat([
      decipher.update(Buffer.from(dataB64, 'base64')),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    return null;
  }
}
