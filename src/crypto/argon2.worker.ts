/// <reference lib="webworker" />

import { argon2id } from '@noble/hashes/argon2.js';
import { hmac } from '@noble/hashes/hmac.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { utf8ToBytes } from '@noble/hashes/utils.js';

import type { KdfParams } from '@/types/vault';

interface DeriveKeysRequest {
  id: string;
  action: 'deriveKeys';
  masterPassword: string;
  salt: string;
  kdf: KdfParams;
}

type WorkerRequest = DeriveKeysRequest;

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

function b64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesToB64(bytes: Uint8Array): string {
  let bin = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode(...bytes.subarray(i, Math.min(i + CHUNK, bytes.length)));
  }
  return btoa(bin);
}

self.addEventListener('message', (evt: MessageEvent<WorkerRequest>) => {
  const req = evt.data;
  try {
    if (!req || req.action !== 'deriveKeys') {
      throw new Error(`Unsupported worker action: ${String((req as { action?: unknown })?.action)}`);
    }

    if (!req.masterPassword) throw new Error('Master password is required');
    if (!req.salt) throw new Error('Salt is required');
    if (req.kdf.algo !== 'argon2id') throw new Error(`Unsupported KDF: ${req.kdf.algo}`);
    if (req.kdf.dkLen !== 32) throw new Error('Argon2 dkLen must be 32 bytes');

    const saltBytes = b64ToBytes(req.salt);
    if (saltBytes.length < 8) throw new Error('Salt must be at least 8 bytes');

    const passwordBytes = utf8ToBytes(req.masterPassword);

    const masterKeyBytes = argon2id(passwordBytes, saltBytes, {
      m: req.kdf.m,
      t: req.kdf.t,
      p: req.kdf.p,
      dkLen: req.kdf.dkLen
    });

    if (masterKeyBytes.length !== 32) {
      throw new Error('Argon2id returned an unexpected key length');
    }

    const authHashBytes = hmac(sha256, masterKeyBytes, passwordBytes);
    const authHash = bytesToB64(authHashBytes);

    passwordBytes.fill(0);
    saltBytes.fill(0);
    authHashBytes.fill(0);

    let transferBuffer: ArrayBuffer;
    if (
      masterKeyBytes.byteOffset === 0 &&
      masterKeyBytes.byteLength === masterKeyBytes.buffer.byteLength
    ) {
      transferBuffer = masterKeyBytes.buffer as ArrayBuffer;
    } else {
      transferBuffer = masterKeyBytes.slice().buffer;
      masterKeyBytes.fill(0);
    }

    const success: DeriveKeysSuccess = {
      id: req.id,
      ok: true,
      masterKey: transferBuffer,
      authHash
    };
    self.postMessage(success, { transfer: [transferBuffer] });
  } catch (err) {
    const failure: WorkerFailure = {
      id: req?.id ?? 'unknown',
      ok: false,
      error: err instanceof Error ? err.message : 'Unknown crypto worker error'
    };
    self.postMessage(failure);
  }
});

export {};