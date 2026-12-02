/**
 * Locxy — Vault persistence layer.
 *
 * Every value that leaves the client for Firestore is ciphertext produced
 * by cryptoEngine.encryptItem / encryptJson. Every value coming back is
 * decrypted into `DecryptedVaultItem` / `DecryptedFolder` before leaving
 * this module. Nothing cleartext is ever written to Firestore.
 */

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
  type DecryptedFolder,
  type DecryptedVaultItem,
  type FolderPayload,
  type FolderRecord,
  type ItemType,
  type LoginItemPayload,
  type CardItemPayload,
  type IdentityItemPayload,
  type NoteItemPayload,
  type SendPayload,
  type SendRecord,
  type SshKeyItemPayload,
  type VaultItemPayload,
  type VaultItemRecord
} from '@/types/vault';

/* ================================================================== *
 *  Subscription helpers
 * ================================================================== */

function itemsCol(userId: string) {
  return collection(db, 'users', userId, 'items');
}

function foldersCol(userId: string) {
  return collection(db, 'users', userId, 'folders');
}

/**
 * Subscribe to the user's encrypted item list, decrypting on every snapshot.
 * Returns the unsubscribe function. If the caller calls this while the
 * vaultKey is null (shouldn't happen), it throws.
 */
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
  // Fresh IV per edit — encryptItem generates one internally.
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

/**
 * Hard-delete every item whose `deletedAt` is older than 30 days.
 * Called by the app on unlock; idempotent and safe to run repeatedly.
 */
export async function purgeExpiredTrash(userId: string): Promise<number> {
  const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const q = query(itemsCol(userId), where('deletedAt', '<', cutoff));

  let deleted = 0;
  // Single-pass; if the backlog is enormous the next unlock picks up
  // where this left off.
  const snap = await getDocs(q);
  await Promise.all(
    snap.docs.map(async (d) => {
      await deleteDoc(d.ref);
      deleted += 1;
    })
  );
  return deleted;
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
  if (!trimmed) throw new Error('Folder name cannot be empty');
  if (trimmed.length > 64) throw new Error('Folder name must be 64 characters or fewer');

  const id = crypto.randomUUID();
  const encrypted = await cryptoEngine.encryptJson(vaultKey, { name: trimmed });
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
  newName: string
): Promise<void> {
  const trimmed = newName.trim();
  if (!trimmed) throw new Error('Folder name cannot be empty');

  const encrypted = await cryptoEngine.encryptJson(vaultKey, { name: trimmed });
  await updateDoc(doc(db, 'users', userId, 'folders', folderId), {
    ciphertext: encrypted.ciphertext,
    iv: encrypted.iv,
    updatedAt: Date.now()
  });
}

/**
 * Delete a folder and un-file any items it contained. Items are NOT
 * deleted — they lose their `folderId` and surface under "No folder".
 */
export async function deleteFolder(
  userId: string,
  folderId: string
): Promise<void> {
  // Detach items first so a mid-flight failure leaves no orphaned refs.
  const itemsSnap = await getDocs(itemsCol(userId));
  await Promise.all(
    itemsSnap.docs
      .filter((d) => (d.data() as VaultItemRecord).folderId === folderId)
      .map((d) =>
        updateDoc(d.ref, { folderId: null, updatedAt: Date.now() })
      )
  );

  await deleteDoc(doc(db, 'users', userId, 'folders', folderId));
}

/* ================================================================== *
 *  Encrypted Send
 * ================================================================== */

export interface CreateSendOptions {
  userId: string;
  name: string;
  text: string;
  expiresInMs: number;
  maxViews: number;
  /** If provided, the URL fragment carries the PBKDF2 salt instead of the key. */
  password?: string;
}

export interface CreatedSend {
  sendId: string;
  url: string;
  hasPassword: boolean;
}

const PBKDF2_ITERATIONS = 100_000;
const PBKDF2_HASH: 'SHA-256' = 'SHA-256';

async function deriveSendKeyFromPassword(
  password: string,
  salt: Uint8Array<ArrayBuffer>
): Promise<CryptoKey> {
  const baseKey = await crypto.subtle.importKey(
    'raw',
    cryptoEngine.utf8Encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: PBKDF2_HASH },
    baseKey,
    256
  );
  return crypto.subtle.importKey(
    'raw',
    bits,
    { name: 'AES-GCM' },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function createSend({
  userId,
  name,
  text,
  expiresInMs,
  maxViews,
  password
}: CreateSendOptions): Promise<CreatedSend> {
  if (expiresInMs < 60_000) throw new Error('Send must live at least 1 minute');
  if (maxViews < 1 || maxViews > 100) throw new Error('maxViews must be 1..100');

  let encryptionKey: CryptoKey;
  let fragmentValue: string;

  if (password) {
    const salt = cryptoEngine.randomBytes(16);
    encryptionKey = await deriveSendKeyFromPassword(password, salt);
    fragmentValue = cryptoEngine.bytesToBase64(salt);
  } else {
    const raw = cryptoEngine.randomBytes(32);
    encryptionKey = await crypto.subtle.importKey(
      'raw',
      raw,
      { name: 'AES-GCM' },
      false,
      ['encrypt', 'decrypt']
    );
    fragmentValue = cryptoEngine.bytesToBase64(raw);
  }

  const payload: SendPayload = { name, text };
  const encrypted = await cryptoEngine.encryptJson(encryptionKey, payload);
  const id = crypto.randomUUID();
  const nowMs = Date.now();

  const record: SendRecord = {
    id,
    ciphertext: encrypted.ciphertext,
    iv: encrypted.iv,
    hasPassword: Boolean(password),
    expiresAt: nowMs + expiresInMs,
    maxViews,
    views: 0,
    createdAt: nowMs,
    creatorUid: userId
  };

  await setDoc(doc(db, 'sends', id), record);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return {
    sendId: id,
    url: `${origin}/send/${id}#key=${fragmentValue}`,
    hasPassword: Boolean(password)
  };
}

/**
 * Consume a Send: verify budget, decrypt, increment views.
 * Returns null if the Send is expired/exhausted (rather than throwing),
 * so the UI can render a friendly empty state.
 */
export async function consumeSend(
  sendId: string,
  password?: string
): Promise<SendPayload | null> {
  const snap = await getDoc(doc(db, 'sends', sendId));
  if (!snap.exists()) return null;

  const record = snap.data() as SendRecord;
  if (record.expiresAt <= Date.now()) return null;
  if (record.views >= record.maxViews) return null;

  const fragment = parseFragmentKey();
  if (!fragment) return null;

  let key: CryptoKey;
  if (record.hasPassword) {
    if (!password) throw new Error('Password required');
    const salt = cryptoEngine.base64ToBytes(fragment);
    key = await deriveSendKeyFromPassword(password, salt);
  } else {
    const raw = cryptoEngine.base64ToBytes(fragment);
    key = await crypto.subtle.importKey(
      'raw',
      raw,
      { name: 'AES-GCM' },
      false,
      ['decrypt']
    );
  }

  const payload = await cryptoEngine.decryptJson<SendPayload>(key, {
    ciphertext: record.ciphertext,
    iv: record.iv
  });

  // Best-effort atomic view increment; failure due to a race is acceptable.
  try {
    await updateDoc(doc(db, 'sends', sendId), { views: increment(1) });
  } catch {
    /* another client consumed the last view first */
  }

  return payload;
}

/** Parse `#key=…` out of the current URL hash, if present. */
export function parseFragmentKey(hash?: string): string | null {
  const h = hash ?? (typeof window !== 'undefined' ? window.location.hash : '');
  if (!h) return null;
  const stripped = h.startsWith('#') ? h.slice(1) : h;
  const params = new URLSearchParams(stripped);
  return params.get('key');
}

/** Delete the caller's own Send. */
export async function deleteSend(sendId: string): Promise<void> {
  await deleteDoc(doc(db, 'sends', sendId));
}

/* ================================================================== *
 *  Type guard helper used by the UI
 * ================================================================== */

export function isLoginItem(item: DecryptedVaultItem): item is DecryptedVaultItem & { payload: LoginItemPayload } {
  return item.payload.type === 'login';
}

export function isCardItem(item: DecryptedVaultItem): item is DecryptedVaultItem & { payload: CardItemPayload } {
  return item.payload.type === 'card';
}

export function isIdentityItem(item: DecryptedVaultItem): item is DecryptedVaultItem & { payload: IdentityItemPayload } {
  return item.payload.type === 'identity';
}

export function isNoteItem(item: DecryptedVaultItem): item is DecryptedVaultItem & { payload: NoteItemPayload } {
  return item.payload.type === 'note';
}

export function isSshKeyItem(item: DecryptedVaultItem): item is DecryptedVaultItem & { payload: SshKeyItemPayload } {
  return item.payload.type === 'sshKey';
}

/** Read-only accessor for a single item's type without exposing payloads. */
export function itemTypeOf(item: DecryptedVaultItem): ItemType {
  return item.type;
}

export async function createLoginFromExtension(
  userId: string,
  vaultKey: CryptoKey,
  input: {
    name: string;
    url: string;
    username: string;
    password: string;
    recoveryCodes?: string[];
  }
): Promise<string> {
  const id = crypto.randomUUID();
  const now = Date.now();
  const cleanUrl = input.url.trim();
  const cleanCodes = (input.recoveryCodes ?? [])
    .map((c) => c.trim())
    .filter(Boolean);

  const payload: VaultItemPayload = {
    type: 'login',
    name: input.name.trim() || cleanUrl || 'Untitled Login',
    notes: '',
    customFields: [],
    reprompt: 0,
    login: {
      username: input.username.trim(),
      password: input.password,
      uris: cleanUrl ? [{ uri: cleanUrl, match: 'domain' }] : [],
      totp: '',
      recoveryCodes: cleanCodes,
      passwordRevisionDate: now
    }
  };

  const encrypted = await cryptoEngine.encryptItem(vaultKey, payload);

  await setDoc(doc(db, 'users', userId, 'items', id), {
    id,
    type: 'login',
    folderId: null,
    favorite: false,
    ciphertext: encrypted.ciphertext,
    iv: encrypted.iv,
    createdAt: now,
    updatedAt: now,
    deletedAt: null
  });

  return id;
}