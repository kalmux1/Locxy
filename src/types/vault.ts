/**
 * Locxy — shared domain types.
 *
 * SECURITY INVARIANT: everything in a `*Payload` interface is serialised to
 * JSON, encrypted with the VaultKey (AES-256-GCM) inside the Web Worker, and
 * stored as a single opaque `ciphertext` blob. Only the fields declared on
 * `*Record` interfaces are ever visible to Firestore.
 */

/* ------------------------------------------------------------------ *
 * Item types
 * ------------------------------------------------------------------ */

export type ItemType = 'login' | 'card' | 'identity' | 'note' | 'sshKey';

export const ITEM_TYPES = ['login', 'card', 'identity', 'note', 'sshKey'] as const;

export const ITEM_TYPE_LABELS: Record<ItemType, string> = {
  login: 'Login',
  card: 'Payment Card',
  identity: 'Identity',
  note: 'Secure Note',
  sshKey: 'SSH Key'
};

/* ------------------------------------------------------------------ *
 * Login
 * ------------------------------------------------------------------ */

export type UriMatch = 'domain' | 'host' | 'startsWith' | 'exact' | 'regex' | 'never';

export interface LoginUri {
  uri: string;
  match: UriMatch;
}

export interface LoginData {
  username: string;
  password: string;
  /** otpauth:// URI (or bare base32 secret). Empty string when unused. */
  totp: string;
  /** Optional one-time 2FA backup / recovery codes. */
  recoveryCodes?: string[];
  uris: LoginUri[];
  /** epoch ms of the last password change, or null. */
  passwordRevisionDate: number | null;
}

/* ------------------------------------------------------------------ *
 * Payment card
 * ------------------------------------------------------------------ */

export type CardBrand =
  | 'visa'
  | 'mastercard'
  | 'amex'
  | 'discover'
  | 'diners'
  | 'jcb'
  | 'maestro'
  | 'unionpay'
  | 'other';

export interface CardData {
  cardholderName: string;
  brand: CardBrand;
  number: string;
  /** 1–12, zero-padded string ("01"). */
  expMonth: string;
  /** 4-digit string ("2031"). */
  expYear: string;
  code: string;
}

/* ------------------------------------------------------------------ *
 * Identity
 * ------------------------------------------------------------------ */

export interface IdentityData {
  title: string;
  firstName: string;
  middleName: string;
  lastName: string;
  username: string;
  company: string;
  ssn: string;
  passportNumber: string;
  licenseNumber: string;
  email: string;
  phone: string;
  address1: string;
  address2: string;
  address3: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  /** ISO date string (YYYY-MM-DD). */
  birthDate: string;
}

/* ------------------------------------------------------------------ *
 * SSH key
 * ------------------------------------------------------------------ */

export interface SshKeyData {
  privateKey: string;
  publicKey: string;
  /** SHA-256 fingerprint, e.g. "SHA256:abc…". */
  fingerprint: string;
}

/* ------------------------------------------------------------------ *
 * Custom fields (all types support them)
 * ------------------------------------------------------------------ */

export type CustomFieldType = 'text' | 'hidden' | 'boolean';

export interface CustomField {
  name: string;
  value: string;
  type: CustomFieldType;
}

/* ------------------------------------------------------------------ *
 * Encrypted payload (what actually goes into `ciphertext`)
 * ------------------------------------------------------------------ */

export interface ItemMeta {
  name: string;
  notes: string;
  /** 0 = no master-password re-prompt, 1 = re-prompt before reveal. */
  reprompt: 0 | 1;
  customFields: CustomField[];
}

export interface LoginItemPayload extends ItemMeta {
  type: 'login';
  login: LoginData;
}

export interface CardItemPayload extends ItemMeta {
  type: 'card';
  card: CardData;
}

export interface IdentityItemPayload extends ItemMeta {
  type: 'identity';
  identity: IdentityData;
}

export interface NoteItemPayload extends ItemMeta {
  type: 'note';
  secureNote: { type: 0 };
}

export interface SshKeyItemPayload extends ItemMeta {
  type: 'sshKey';
  sshKey: SshKeyData;
}

export type VaultItemPayload =
  | LoginItemPayload
  | CardItemPayload
  | IdentityItemPayload
  | NoteItemPayload
  | SshKeyItemPayload;

/* ------------------------------------------------------------------ *
 * Firestore documents (cleartext metadata only)
 * ------------------------------------------------------------------ */

export interface VaultItemRecord {
  id: string;
  /** base64(AES-256-GCM ciphertext) of the JSON-serialised payload. */
  ciphertext: string;
  /** base64 96-bit IV, unique per write. */
  iv: string;
  type: ItemType;
  folderId: string | null;
  favorite: boolean;
  /** epoch ms when moved to Trash, or null. */
  deletedAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface DecryptedVaultItem extends VaultItemRecord {
  payload: VaultItemPayload;
}

export interface FolderRecord {
  id: string;
  ciphertext: string;
  iv: string;
  createdAt: number;
  updatedAt: number;
}

export interface FolderPayload {
  name: string;
}

export interface DecryptedFolder extends FolderRecord {
  name: string;
}

/* ------------------------------------------------------------------ *
 * Key hierarchy
 * ------------------------------------------------------------------ */

export interface KdfParams {
  algo: 'argon2id';
  /** memory in KiB */
  m: number;
  /** iterations */
  t: number;
  /** parallelism */
  p: number;
  /** derived key length in bytes (always 32) */
  dkLen: number;
  version: 1;
}

export const DEFAULT_KDF_PARAMS: KdfParams = {
  algo: 'argon2id',
  m: 65536,
  t: 3,
  p: 1,
  dkLen: 32,
  version: 1
};

export const KDF_PARAM_BOUNDS = {
  m: { min: 8192, max: 1048576 },
  t: { min: 1, max: 10 },
  p: { min: 1, max: 4 }
} as const;

/** Firestore `users/{uid}` document. Public key material only. */
export interface UserProfileRecord {
  /** base64 128-bit Argon2 salt (generated once at signup). */
  salt: string;
  kdf: KdfParams;
  /** base64(AES-256-GCM(VaultKey, key = MasterKey)). */
  wrappedVaultKey: string;
  vaultKeyIv: string;
  createdAt: number;
  updatedAt: number;
}

/** Generic encrypted blob used across the crypto engine. */
export interface EncryptedBlob {
  iv: string;
  ciphertext: string;
}

/* ------------------------------------------------------------------ *
 * Encrypted Send
 * ------------------------------------------------------------------ */

export interface SendRecord {
  id: string;
  ciphertext: string;
  iv: string;
  hasPassword: boolean;
  /** epoch ms */
  expiresAt: number;
  maxViews: number;
  views: number;
  createdAt: number;
  creatorUid: string;
}

export interface SendPayload {
  name: string;
  text: string;
}

export type SendExpiryOption = '1h' | '1d' | '3d' | '7d' | '30d';

export const SEND_EXPIRY_MS: Record<SendExpiryOption, number> = {
  '1h': 60 * 60 * 1000,
  '1d': 24 * 60 * 60 * 1000,
  '3d': 3 * 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
  '30d': 30 * 24 * 60 * 60 * 1000
};

/* ------------------------------------------------------------------ *
 * TOTP
 * ------------------------------------------------------------------ */

export interface TotpCode {
  /** Zero-padded numeric code. */
  code: string;
  /** Seconds remaining in the current window. */
  remaining: number;
  /** Window size in seconds (usually 30). */
  period: number;
}

/* ------------------------------------------------------------------ *
 * Generators
 * ------------------------------------------------------------------ */

export interface PasswordGeneratorOptions {
  length: number;
  uppercase: boolean;
  lowercase: boolean;
  numbers: boolean;
  symbols: boolean;
  avoidAmbiguous: boolean;
}

export const DEFAULT_PASSWORD_OPTIONS: PasswordGeneratorOptions = {
  length: 20,
  uppercase: true,
  lowercase: true,
  numbers: true,
  symbols: true,
  avoidAmbiguous: true
};

export interface PassphraseGeneratorOptions {
  words: number;
  separator: string;
  capitalize: boolean;
  includeNumber: boolean;
}

export const DEFAULT_PASSPHRASE_OPTIONS: PassphraseGeneratorOptions = {
  words: 4,
  separator: '-',
  capitalize: true,
  includeNumber: true
};

export type UsernameStyle = 'word' | 'email' | 'alias';

export interface UsernameGeneratorOptions {
  style: UsernameStyle;
  domain: string;
  separator: string;
  capitalize: boolean;
}

export const DEFAULT_USERNAME_OPTIONS: UsernameGeneratorOptions = {
  style: 'email',
  domain: 'locxy.me',
  separator: '.',
  capitalize: false
};

/* ------------------------------------------------------------------ *
 * Vault health
 * ------------------------------------------------------------------ */

export type HealthIssueKind = 'weak' | 'reused' | 'insecure' | 'exposed';

export interface HealthIssue {
  itemId: string;
  itemName: string;
  /** Human-readable context, e.g. "used 4 times" or "pwned 12,043 times". */
  detail: string;
}

export interface HealthReport {
  generatedAt: number;
  /** number of login items scanned */
  scanned: number;
  weak: HealthIssue[];
  reused: HealthIssue[];
  insecure: HealthIssue[];
  exposed: HealthIssue[];
  /** 0–100 aggregate score. */
  score: number;
}

/* ------------------------------------------------------------------ *
 * UI preferences (non-secret, may persist locally)
 * ------------------------------------------------------------------ */

export type ThemeMode = 'dark' | 'light' | 'system';

export type AutoLockMinutes = 1 | 5 | 15 | 30;

export const AUTO_LOCK_OPTIONS: readonly AutoLockMinutes[] = [1, 5, 15, 30] as const;

export type VaultFilter =
  | 'all'
  | 'favorites'
  | 'trash'
  | `folder:${string}`
  | `type:${ItemType}`;

export type SortMode = 'name' | 'updated' | 'created';

export type ToastKind = 'success' | 'error' | 'info';

export interface ToastMessage {
  id: string;
  kind: ToastKind;
  message: string;
}

/* ------------------------------------------------------------------ *
 * Auth / session
 * ------------------------------------------------------------------ */

export type AuthStatus =
  | 'initialising'
  | 'signed-out'
  | 'locked'
  | 'unlocked';

export interface SessionKeys {
  /** Non-extractable in practice: held only in RAM. */
  masterKey: CryptoKey;
  vaultKey: CryptoKey;
  /** Cached for AuthHash re-derivation on re-auth. */
  kdfSalt: string;
  kdfParams: KdfParams;
}