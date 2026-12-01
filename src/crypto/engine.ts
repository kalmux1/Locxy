import type {
  EncryptedBlob,
  KdfParams,
  VaultItemPayload
} from '@/types/vault';

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export function utf8Encode(s: string): Uint8Array<ArrayBuffer> {
  return textEncoder.encode(s);
}

export function utf8Decode(b: Uint8Array): string {
  return textDecoder.decode(b);
}

export function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode(...bytes.subarray(i, Math.min(i + CHUNK, bytes.length)));
  }
  return btoa(bin);
}

export function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function zeroize(...arrays: Array<Uint8Array | null | undefined>): void {
  for (const a of arrays) {
    if (a && a.byteLength > 0) a.fill(0);
  }
}

export function randomBytes(n: number): Uint8Array<ArrayBuffer> {
  if (!Number.isInteger(n) || n <= 0) throw new Error('randomBytes: length must be positive');
  const out = new Uint8Array(new ArrayBuffer(n));
  crypto.getRandomValues(out);
  return out;
}

export function generateSalt(bytes: number = 16): string {
  if (bytes < 8) throw new Error('Salt must be at least 8 bytes');
  return bytesToBase64(randomBytes(bytes));
}

const IV_LENGTH = 12;
const TAG_LENGTH = 128;
const AES_KEY_LENGTH = 256;

interface DeriveKeysRequest {
  id: string;
  action: 'deriveKeys';
  masterPassword: string;
  salt: string;
  kdf: KdfParams;
}

interface DeriveKeysSuccess {
  id: string;
  ok: true;
  masterKey: ArrayBuffer;
  authHash: string;
}

interface WorkerFailure {
  id: string;
  ok: false;
  error: string;
}

type WorkerResponse = DeriveKeysSuccess | WorkerFailure;

interface PendingCall {
  resolve: (value: DeriveKeysSuccess) => void;
  reject: (reason: Error) => void;
}

class Argon2WorkerClient {
  private worker: Worker | null = null;
  private pending = new Map<string, PendingCall>();
  private seq = 0;

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    const w = new Worker(new URL('./argon2.worker.ts', import.meta.url), {
      type: 'module',
      name: 'locxy-argon2'
    });

    w.addEventListener('message', (evt: MessageEvent<WorkerResponse>) => {
      const data = evt.data;
      const call = this.pending.get(data.id);
      if (!call) return;
      this.pending.delete(data.id);
      if (data.ok) call.resolve(data);
      else call.reject(new Error(data.error));
    });

    w.addEventListener('error', (evt: ErrorEvent) => {
      const err = new Error(evt.message || 'Argon2 worker crashed');
      for (const call of this.pending.values()) call.reject(err);
      this.pending.clear();
      try {
        w.terminate();
      } catch {
        /* ignore */
      }
      if (this.worker === w) this.worker = null;
    });

    w.addEventListener('messageerror', () => {
      for (const call of this.pending.values()) {
        call.reject(new Error('Argon2 worker message could not be deserialized'));
      }
      this.pending.clear();
    });

    this.worker = w;
    return w;
  }

  async derive(masterPassword: string, salt: string, kdf: KdfParams): Promise<DeriveKeysSuccess> {
    const worker = this.ensureWorker();
    const id = `derive:${Date.now()}:${this.seq++}`;
    const req: DeriveKeysRequest = {
      id,
      action: 'deriveKeys',
      masterPassword,
      salt,
      kdf
    };
    return new Promise<DeriveKeysSuccess>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      worker.postMessage(req);
    });
  }

  terminate(): void {
    const err = new Error('Crypto worker terminated');
    for (const call of this.pending.values()) call.reject(err);
    this.pending.clear();
    if (this.worker) {
      try {
        this.worker.terminate();
      } catch {
        /* ignore */
      }
      this.worker = null;
    }
  }
}

const argon2Client = new Argon2WorkerClient();

export interface SessionKeys {
  masterKey: CryptoKey;
  authHash: string;
}

async function deriveSessionKeys(
  masterPassword: string,
  salt: string,
  kdf: KdfParams
): Promise<SessionKeys> {
  if (!masterPassword) throw new Error('Master password is required');
  if (!salt) throw new Error('Salt is required');

  const { masterKey: masterKeyBuffer, authHash } = await argon2Client.derive(
    masterPassword,
    salt,
    kdf
  );

  const bytes = new Uint8Array(masterKeyBuffer);
  try {
    const masterKey = await crypto.subtle.importKey(
      'raw',
      bytes,
      { name: 'AES-GCM' },
      false,
      ['wrapKey', 'unwrapKey']
    );
    return { masterKey, authHash };
  } finally {
    zeroize(bytes);
  }
}

async function generateVaultKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey(
    { name: 'AES-GCM', length: AES_KEY_LENGTH },
    true,
    ['encrypt', 'decrypt']
  );
}

async function wrapVaultKey(vaultKey: CryptoKey, masterKey: CryptoKey): Promise<EncryptedBlob> {
  const iv = randomBytes(IV_LENGTH);
  const wrapped = await crypto.subtle.wrapKey('raw', vaultKey, masterKey, {
    name: 'AES-GCM',
    iv,
    tagLength: TAG_LENGTH
  });
  return {
    ciphertext: bytesToBase64(new Uint8Array(wrapped)),
    iv: bytesToBase64(iv)
  };
}

async function unwrapVaultKey(blob: EncryptedBlob, masterKey: CryptoKey): Promise<CryptoKey> {
  const iv = base64ToBytes(blob.iv);
  if (iv.length !== IV_LENGTH) throw new Error('Invalid VaultKey IV');
  const wrapped = base64ToBytes(blob.ciphertext);
  if (wrapped.length !== AES_KEY_LENGTH / 8 + TAG_LENGTH / 8) {
    throw new Error('Invalid wrapped VaultKey length');
  }
  return crypto.subtle.unwrapKey(
    'raw',
    wrapped,
    masterKey,
    { name: 'AES-GCM', iv, tagLength: TAG_LENGTH },
    { name: 'AES-GCM', length: AES_KEY_LENGTH },
    false,
    ['encrypt', 'decrypt']
  );
}

async function unwrapVaultKeyExtractable(
  blob: EncryptedBlob,
  masterKey: CryptoKey
): Promise<CryptoKey> {
  const iv = base64ToBytes(blob.iv);
  if (iv.length !== IV_LENGTH) throw new Error('Invalid VaultKey IV');
  const wrapped = base64ToBytes(blob.ciphertext);
  return crypto.subtle.unwrapKey(
    'raw',
    wrapped,
    masterKey,
    { name: 'AES-GCM', iv, tagLength: TAG_LENGTH },
    { name: 'AES-GCM', length: AES_KEY_LENGTH },
    true,
    ['encrypt', 'decrypt']
  );
}

async function encryptBytes(key: CryptoKey, data: Uint8Array<ArrayBuffer>): Promise<EncryptedBlob> {
  const iv = randomBytes(IV_LENGTH);
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, tagLength: TAG_LENGTH },
    key,
    data
  );
  return {
    ciphertext: bytesToBase64(new Uint8Array(ciphertext)),
    iv: bytesToBase64(iv)
  };
}

async function decryptBytes(key: CryptoKey, blob: EncryptedBlob): Promise<Uint8Array<ArrayBuffer>> {
  const iv = base64ToBytes(blob.iv);
  if (iv.length !== IV_LENGTH) throw new Error('Invalid IV length');
  const ciphertext = base64ToBytes(blob.ciphertext);
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv, tagLength: TAG_LENGTH },
    key,
    ciphertext
  );
  return new Uint8Array(plaintext);
}

async function encryptJson<T>(key: CryptoKey, value: T): Promise<EncryptedBlob> {
  const bytes = utf8Encode(JSON.stringify(value));
  try {
    return await encryptBytes(key, bytes);
  } finally {
    zeroize(bytes);
  }
}

async function decryptJson<T>(key: CryptoKey, blob: EncryptedBlob): Promise<T> {
  const bytes = await decryptBytes(key, blob);
  try {
    return JSON.parse(utf8Decode(bytes)) as T;
  } finally {
    zeroize(bytes);
  }
}

async function encryptItem(key: CryptoKey, payload: VaultItemPayload): Promise<EncryptedBlob> {
  return encryptJson(key, payload);
}

async function decryptItem<T extends VaultItemPayload = VaultItemPayload>(
  key: CryptoKey,
  blob: EncryptedBlob
): Promise<T> {
  return decryptJson<T>(key, blob);
}

async function sha1Hex(text: string): Promise<string> {
  const bytes = utf8Encode(text);
  try {
    const digest = await crypto.subtle.digest('SHA-1', bytes);
    return hexOf(new Uint8Array(digest));
  } finally {
    zeroize(bytes);
  }
}

async function sha256Hex(text: string): Promise<string> {
  const bytes = utf8Encode(text);
  try {
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return hexOf(new Uint8Array(digest));
  } finally {
    zeroize(bytes);
  }
}

function hexOf(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, '0');
  return out;
}

function isCryptoAvailable(): boolean {
  return (
    typeof crypto !== 'undefined' &&
    typeof crypto.subtle !== 'undefined' &&
    typeof crypto.getRandomValues === 'function'
  );
}

export const cryptoEngine = {
  deriveSessionKeys,
  generateSalt,
  generateVaultKey,
  wrapVaultKey,
  unwrapVaultKey,
  unwrapVaultKeyExtractable,
  encryptBytes,
  decryptBytes,
  encryptJson,
  decryptJson,
  encryptItem,
  decryptItem,
  sha1Hex,
  sha256Hex,
  randomBytes,
  bytesToBase64,
  base64ToBytes,
  utf8Encode,
  utf8Decode,
  zeroize,
  isCryptoAvailable,
  terminate(): void {
    argon2Client.terminate();
  }
} as const;

export type CryptoEngine = typeof cryptoEngine;