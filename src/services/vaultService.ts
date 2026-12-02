import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where
} from 'firebase/firestore';

import { db } from '@/lib/firebase';
import { cryptoEngine } from '@/crypto/engine';
import {
  type CardItemPayload,
  type DecryptedFolder,
  type DecryptedVaultItem,
  type FolderPayload,
  type FolderRecord,
  type IdentityItemPayload,
  type LoginItemPayload,
  type NoteItemPayload,
  type SendPayload,
  type SendRecord,
  type SshKeyItemPayload,
  type VaultItemPayload,
  type VaultItemRecord
} from '@/types/vault';

/* ================================================================== *
 *  Collection helpers
 * ================================================================== */

function itemsCol(userId: string) {
  return collection(db, 'users', userId, 'items');
}

function foldersCol(userId: string) {
  return collection(db, 'users', userId, 'folders');
}

/* ================================================================== *
 *  Subscription helpers
 * ================================================================== */

export function subscribeToItems(
  userId: string,
  vaultKey: CryptoKey,
  onItems: (items: DecryptedVaultItem[]) => void,
  onError: (err: Error) => void
): () => void {
  const q = query(itemsCol(userId), orderBy('updatedAt', 'desc'));

  return onSnapshot(
    q,
    async (snap) => {
      try {
        const decrypted = await Promise.all(
          snap.docs.map(async (d) => {
            const record = d.data() as VaultItemRecord;
            const payload = await cryptoEngine.decryptItem(vaultKey, {
              ciphertext: record.ciphertext,
              iv: record.iv
            });
            return { ...record, payload };
          })
        );
        onItems(decrypted);
      } catch (err) {
        onError(err instanceof Error ? err : new Error('Failed to decrypt items'));
      }
    },
    (err) => onError(err)
  );
}

export function subscribeToFolders(
  userId: string,
  vaultKey: CryptoKey,
  onFolders: (folders: DecryptedFolder[]) => void,
  onError: (err: Error) => void
): () => void {
  const q = query(foldersCol(userId), orderBy('updatedAt', 'desc'));

  return onSnapshot(
    q,
    async (snap) => {
      try {
        const decrypted = await Promise.all(
          snap.docs.map(async (d) => {
            const record = d.data() as FolderRecord;
            const { name } = await cryptoEngine.decryptJson<FolderPayload>(vaultKey, {
              ciphertext: record.ciphertext,
              iv: record.iv
            });
            return { ...record, name };
          })
        );
        onFolders(decrypted);
      } catch (err) {
        onError(err instanceof Error ? err : new Error('Failed to decrypt folders'));
      }
    },
    (err) => onError(err)
  );
}

/* ================================================================== *
 *  Item CRUD
 * ================================================================== */

export type VaultItemPayloadInput =
  | Omit<LoginItemPayload, 'type'> & { type: 'login' }
  | Omit<CardItemPayload, 'type'> & { type: 'card' }
  | Omit<IdentityItemPayload, 'type'> & { type: 'identity' }
  | Omit<NoteItemPayload, 'type'> & { type: 'note' }
  | Omit<SshKeyItemPayload, 'type'> & { type: 'sshKey' };

export interface CreateItemOptions {
  userId: string;
  vaultKey: CryptoKey;
  payload: VaultItemPayloadInput;
  folderId?: string | null;
  favorite?: boolean;
}

export async function createItem({
  userId,
  vaultKey,
  payload,
  folderId = null,
  favorite = false
}: CreateItemOptions): Promise<DecryptedVaultItem> {
  const id = crypto.randomUUID();
  const fullPayload = payload as VaultItemPayload;
  const encrypted = await cryptoEngine.encryptItem(vaultKey, fullPayload);
  const nowMs = Date.now();

  const record: VaultItemRecord = {
    id,
    ciphertext: encrypted.ciphertext,
    iv: encrypted.iv,
    type: fullPayload.type,
    folderId,
    favorite,
    deletedAt: null,
    createdAt: nowMs,
    updatedAt: nowMs
  };

  await setDoc(doc(db, 'users', userId, 'items', id), record);
  return { ...record, payload: fullPayload };
}

export interface UpdateItemOptions {
  userId: string;
  vaultKey: CryptoKey;
  itemId: string;
  payload: VaultItemPayload;
  folderId?: string | null;
  favorite?: boolean;
}

export async function updateItem({
  userId,
  vaultKey,
  itemId,
  payload,
  folderId,
  favorite
}: UpdateItemOptions): Promise<void> {
  const encrypted = await cryptoEngine.encryptItem(vaultKey, payload);

  const patch: Record<string, unknown> = {
    ciphertext: encrypted.ciphertext,
    iv: encrypted.iv,
    type: payload.type,
    updatedAt: Date.now()
  };
  if (folderId !== undefined) patch.folderId = folderId;
  if (favorite !== undefined) patch.favorite = favorite;

  await updateDoc(doc(db, 'users', userId, 'items', itemId), patch);
}

export async function setFavorite(
  userId: string,
  itemId: string,
  favorite: boolean
): Promise<void> {
  await updateDoc(doc(db, 'users', userId, 'items', itemId), {
    favorite,
    updatedAt: Date.now()
  });
}

export async function moveToTrash(userId: string, itemId: string): Promise<void> {
  await updateDoc(doc(db, 'users', userId, 'items', itemId), {
    deletedAt: Date.now(),
    updatedAt: Date.now()
  });
}

export async function restoreFromTrash(userId: string, itemId: string): Promise<void> {
  await updateDoc(doc(db, 'users', userId, 'items', itemId), {
    deletedAt: null,
    updatedAt: Date.now()
  });
}

export async function deleteItemPermanently(userId: string, itemId: string): Promise<void> {
  await deleteDoc(doc(db, 'users', userId, 'items', itemId));
}

export async function purgeExpiredTrash(
  userId: string,
  retentionDays: number = 30
): Promise<number> {
  const cutoff = Date.now() - retentionDays * 86_400_000;
  const q = query(itemsCol(userId), where('deletedAt', '!=', null));
  const snap = await getDocs(q);

  let purged = 0;
  for (const d of snap.docs) {
    const data = d.data() as VaultItemRecord;
    if (typeof data.deletedAt === 'number' && data.deletedAt < cutoff) {
      await deleteDoc(d.ref);
      purged += 1;
    }
  }
  return purged;
}

/* ================================================================== *
 *  Folder CRUD
 * ================================================================== */

export async function createFolder(
  userId: string,
  vaultKey: CryptoKey,
  name: string
): Promise<DecryptedFolder> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Folder name is required');

  const id = crypto.randomUUID();
  const encrypted = await cryptoEngine.encryptJson<FolderPayload>(vaultKey, { name: trimmed });
  const nowMs = Date.now();

  const record: FolderRecord = {
    id,
    ciphertext: encrypted.ciphertext,
    iv: encrypted.iv,
    createdAt: nowMs,
    updatedAt: nowMs
  };

  await setDoc(doc(db, 'users', userId, 'folders', id), record);
  return { ...record, name: trimmed };
}

export async function updateFolder(
  userId: string,
  vaultKey: CryptoKey,
  folderId: string,
  name: string
): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Folder name is required');

  const encrypted = await cryptoEngine.encryptJson<FolderPayload>(vaultKey, { name: trimmed });
  await updateDoc(doc(db, 'users', userId, 'folders', folderId), {
    ciphertext: encrypted.ciphertext,
    iv: encrypted.iv,
    updatedAt: Date.now()
  });
}

export async function deleteFolder(userId: string, folderId: string): Promise<void> {
  const q = query(itemsCol(userId), where('folderId', '==', folderId));
  const snap = await getDocs(q);
  for (const d of snap.docs) {
    await updateDoc(d.ref, { folderId: null, updatedAt: Date.now() });
  }
  await deleteDoc(doc(db, 'users', userId, 'folders', folderId));
}

/* ================================================================== *
 *  Extension quick-create helper
 * ================================================================== */

export interface ExtensionCreateLoginInput {
  name: string;
  url: string;
  username: string;
  password: string;
  recoveryCodes?: string[];
}

export async function createLoginFromExtension(
  userId: string,
  vaultKey: CryptoKey,
  input: ExtensionCreateLoginInput
): Promise<DecryptedVaultItem> {
  const cleanUrl = input.url.trim();
  return createItem({
    userId,
    vaultKey,
    payload: {
      type: 'login',
      name: input.name.trim() || 'Website Login',
      notes: '',
      reprompt: 0,
      customFields: [],
      login: {
        username: input.username.trim(),
        password: input.password,
        totp: '',
        recoveryCodes: (input.recoveryCodes ?? []).map((c) => c.trim()).filter(Boolean),
        uris: cleanUrl ? [{ uri: cleanUrl, match: 'domain' }] : [],
        passwordRevisionDate: Date.now()
      }
    }
  });
}

/* ================================================================== *
 *  Encrypted Send (client-side key in URL #key= fragment)
 * ================================================================== */

export interface CreatedSend {
  sendId: string;
  url: string;
}

export interface CreateSendOptions {
  userId: string;
  name: string;
  text: string;
  expiresInMs: number;
  maxViews: number;
  password?: string;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  return cryptoEngine
    .bytesToBase64(bytes)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlToBytes(b64url: string): Uint8Array<ArrayBuffer> {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return cryptoEngine.base64ToBytes(padded + '='.repeat(padLen));
}

async function deriveSendCryptoKey(
  rawKey: Uint8Array<ArrayBuffer>,
  password?: string
): Promise<CryptoKey> {
  if (!password) {
    return crypto.subtle.importKey('raw', rawKey, { name: 'AES-GCM' }, false, [
      'encrypt',
      'decrypt'
    ]);
  }

  const pwBytes = cryptoEngine.utf8Encode(password);
  try {
    const baseKey = await crypto.subtle.importKey('raw', pwBytes, 'PBKDF2', false, [
      'deriveKey'
    ]);
    return await crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: rawKey,
        iterations: 150_000,
        hash: 'SHA-256'
      },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  } finally {
    cryptoEngine.zeroize(pwBytes);
  }
}

export function parseFragmentKey(): string | null {
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash.replace(/^#/, '');
  if (!hash) return null;
  const params = new URLSearchParams(hash);
  const key = params.get('key');
  return key && key.trim().length > 0 ? key.trim() : null;
}

export async function createSend(options: CreateSendOptions): Promise<CreatedSend> {
  const sendId = crypto.randomUUID();
  const rawKey = cryptoEngine.randomBytes(32);
  const fragmentKey = bytesToBase64Url(rawKey);
  const hasPassword = Boolean(options.password && options.password.length > 0);

  let sendKey: CryptoKey;
  try {
    sendKey = await deriveSendCryptoKey(rawKey, options.password);
  } finally {
    cryptoEngine.zeroize(rawKey);
  }

  const encrypted = await cryptoEngine.encryptJson<SendPayload>(sendKey, {
    name: options.name,
    text: options.text
  });

  const nowMs = Date.now();
  const record: SendRecord = {
    id: sendId,
    ciphertext: encrypted.ciphertext,
    iv: encrypted.iv,
    hasPassword,
    expiresAt: nowMs + options.expiresInMs,
    maxViews: Math.max(1, Math.min(100, options.maxViews)),
    views: 0,
    createdAt: nowMs,
    creatorUid: options.userId
  };

  await setDoc(doc(db, 'sends', sendId), record);

  const origin =
    (import.meta.env.VITE_APP_URL ?? '').replace(/\/+$/, '') || window.location.origin;
  const url = `${origin}/send/${encodeURIComponent(sendId)}#key=${fragmentKey}`;

  return { sendId, url };
}

export async function consumeSend(
  sendId: string,
  password?: string
): Promise<SendPayload | null> {
  const fragmentKey = parseFragmentKey();
  if (!fragmentKey) return null;

  const ref = doc(db, 'sends', sendId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;

  const data = snap.data() as SendRecord;
  if (data.expiresAt <= Date.now() || data.views >= data.maxViews) {
    return null;
  }

  if (data.hasPassword && !password) {
    throw new Error('Password required');
  }

  const rawKey = base64UrlToBytes(fragmentKey);
  let sendKey: CryptoKey;
  try {
    sendKey = await deriveSendCryptoKey(rawKey, data.hasPassword ? password : undefined);
  } finally {
    cryptoEngine.zeroize(rawKey);
  }

  // Decrypt before incrementing view count so a wrong password does not consume a view
  const payload = await cryptoEngine.decryptJson<SendPayload>(sendKey, {
    ciphertext: data.ciphertext,
    iv: data.iv
  });

  await updateDoc(ref, { views: increment(1) });
  return payload;
}

export async function listUserSends(userId: string): Promise<SendRecord[]> {
  const q = query(collection(db, 'sends'), where('creatorUid', '==', userId));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => d.data() as SendRecord)
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function deleteSend(sendId: string): Promise<void> {
  await deleteDoc(doc(db, 'sends', sendId));
}