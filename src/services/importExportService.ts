import { cryptoEngine } from '@/crypto/engine';
import { createFolder, createItem, type VaultItemPayloadInput } from '@/services/vaultService';
import {
  DEFAULT_KDF_PARAMS,
  type CardBrand,
  type CustomField,
  type DecryptedFolder,
  type DecryptedVaultItem,
  type ItemType,
  type KdfParams,
  type LoginUri
} from '@/types/vault';

export interface ImportSummary {
  importedItems: number;
  importedFolders: number;
  skipped: number;
}

/* ================================================================== *
 *  RFC-4180 CSV Parser (supports quoted fields & multiline notes)
 * ================================================================== */

function parseCsvRows(input: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  const normalized = input.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    const next = normalized[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      if (row.some((c) => c.trim().length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  row.push(field);
  if (row.some((c) => c.trim().length > 0)) rows.push(row);
  return rows;
}

/* ================================================================== *
 *  Chrome / Edge / Brave CSV Import
 * ================================================================== */

export async function importChromeCsv(
  userId: string,
  vaultKey: CryptoKey,
  csvText: string
): Promise<ImportSummary> {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    throw new Error('CSV file is empty or missing header row');
  }

  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const nameIdx = headers.indexOf('name');
  const urlIdx = headers.indexOf('url');
  const userIdx = headers.indexOf('username');
  const passIdx = headers.indexOf('password');
  const noteIdx = headers.indexOf('note');

  if (urlIdx === -1 && userIdx === -1 && passIdx === -1) {
    throw new Error('Unrecognized CSV format — expected Chrome/Edge password columns');
  }

  let importedItems = 0;
  let skipped = 0;

  for (let r = 1; r < rows.length; r++) {
    const cols = rows[r];
    const url = (urlIdx >= 0 ? cols[urlIdx] : '')?.trim() ?? '';
    const username = (userIdx >= 0 ? cols[userIdx] : '')?.trim() ?? '';
    const password = (passIdx >= 0 ? cols[passIdx] : '') ?? '';
    const notes = (noteIdx >= 0 ? cols[noteIdx] : '')?.trim() ?? '';
    let name = (nameIdx >= 0 ? cols[nameIdx] : '')?.trim() ?? '';

    if (!name && url) {
      try {
        name = new URL(url).hostname.replace(/^www\./, '');
      } catch {
        name = url;
      }
    }

    if (!name && !username && !password) {
      skipped += 1;
      continue;
    }

    const uris: LoginUri[] = url ? [{ uri: url, match: 'domain' }] : [];

    await createItem({
      userId,
      vaultKey,
      payload: {
        type: 'login',
        name: name || 'Imported login',
        notes,
        reprompt: 0,
        customFields: [],
        login: {
          username,
          password,
          totp: '',
          recoveryCodes: [],
          uris,
          passwordRevisionDate: null
        }
      }
    });
    importedItems += 1;
  }

  return { importedItems, importedFolders: 0, skipped };
}

/* ================================================================== *
 *  Bitwarden JSON Import
 * ================================================================== */

function mapCardBrand(raw?: string): CardBrand {
  const v = (raw ?? '').toLowerCase();
  if (v.includes('visa')) return 'visa';
  if (v.includes('master')) return 'mastercard';
  if (v.includes('amex') || v.includes('american')) return 'amex';
  if (v.includes('discover')) return 'discover';
  if (v.includes('diners')) return 'diners';
  if (v.includes('jcb')) return 'jcb';
  if (v.includes('maestro')) return 'maestro';
  if (v.includes('union')) return 'unionpay';
  return 'other';
}

export async function importBitwardenJson(
  userId: string,
  vaultKey: CryptoKey,
  jsonText: string,
  existingFolders: readonly DecryptedFolder[]
): Promise<ImportSummary> {
  let parsed: {
    encrypted?: boolean;
    folders?: Array<{ id?: string; name?: string }>;
    items?: Array<Record<string, unknown>>;
  };

  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Invalid JSON file');
  }

  if (parsed.encrypted) {
    throw new Error(
      'This Bitwarden export is password-encrypted. Export an unencrypted JSON from Bitwarden locally, import it into Locxy, then delete the temporary file.'
    );
  }

  if (!Array.isArray(parsed.items)) {
    throw new Error('Not a valid Bitwarden JSON export (missing items array)');
  }

  const folderIdMap = new Map<string, string>();
  const existingByName = new Map(
    existingFolders.map((f) => [f.name.trim().toLowerCase(), f.id])
  );
  let importedFolders = 0;

  if (Array.isArray(parsed.folders)) {
    for (const f of parsed.folders) {
      if (!f.id || !f.name?.trim()) continue;
      const key = f.name.trim().toLowerCase();
      const existingId = existingByName.get(key);
      if (existingId) {
        folderIdMap.set(f.id, existingId);
      } else {
        const created = await createFolder(userId, vaultKey, f.name.trim());
        folderIdMap.set(f.id, created.id);
        existingByName.set(key, created.id);
        importedFolders += 1;
      }
    }
  }

  let importedItems = 0;
  let skipped = 0;

  for (const raw of parsed.items) {
    const bwType = Number(raw.type ?? 1);
    const name = String(raw.name ?? 'Imported item');
    const notes = String(raw.notes ?? '');
    const favorite = Boolean(raw.favorite);
    const reprompt = Number(raw.reprompt ?? 0) === 1 ? 1 : 0;
    const mappedFolderId =
      typeof raw.folderId === 'string' ? folderIdMap.get(raw.folderId) ?? null : null;

    const customFields: CustomField[] = Array.isArray(raw.fields)
      ? raw.fields.map((cf: Record<string, unknown>) => ({
          name: String(cf.name ?? ''),
          value: String(cf.value ?? ''),
          type: cf.type === 1 ? 'hidden' : cf.type === 2 ? 'boolean' : 'text'
        }))
      : [];

    let payload: VaultItemPayloadInput | null = null;

    if (bwType === 1) {
      const login = (raw.login ?? {}) as Record<string, unknown>;
      const uris: LoginUri[] = Array.isArray(login.uris)
        ? login.uris
            .map((u: Record<string, unknown>) => ({
              uri: String(u.uri ?? '').trim(),
              match: 'domain' as const
            }))
            .filter((u) => u.uri.length > 0)
        : [];
      const recoveryCodes = Array.isArray(login.recoveryCodes)
        ? login.recoveryCodes.map((c) => String(c).trim()).filter(Boolean)
        : [];

      payload = {
        type: 'login',
        name,
        notes,
        reprompt,
        customFields,
        login: {
          username: String(login.username ?? ''),
          password: String(login.password ?? ''),
          totp: String(login.totp ?? ''),
          recoveryCodes,
          uris,
          passwordRevisionDate: null
        }
      };
    } else if (bwType === 2) {
      payload = {
        type: 'note',
        name,
        notes,
        reprompt,
        customFields,
        secureNote: { type: 0 }
      };
    } else if (bwType === 3) {
      const card = (raw.card ?? {}) as Record<string, unknown>;
      payload = {
        type: 'card',
        name,
        notes,
        reprompt,
        customFields,
        card: {
          cardholderName: String(card.cardholderName ?? ''),
          brand: mapCardBrand(String(card.brand ?? '')),
          number: String(card.number ?? ''),
          expMonth: String(card.expMonth ?? ''),
          expYear: String(card.expYear ?? ''),
          code: String(card.code ?? '')
        }
      };
    } else if (bwType === 4) {
      const idn = (raw.identity ?? {}) as Record<string, unknown>;
      payload = {
        type: 'identity',
        name,
        notes,
        reprompt,
        customFields,
        identity: {
          title: String(idn.title ?? ''),
          firstName: String(idn.firstName ?? ''),
          middleName: String(idn.middleName ?? ''),
          lastName: String(idn.lastName ?? ''),
          username: String(idn.username ?? ''),
          company: String(idn.company ?? ''),
          ssn: String(idn.ssn ?? ''),
          passportNumber: String(idn.passportNumber ?? ''),
          licenseNumber: String(idn.licenseNumber ?? ''),
          email: String(idn.email ?? ''),
          phone: String(idn.phone ?? ''),
          address1: String(idn.address1 ?? ''),
          address2: String(idn.address2 ?? ''),
          address3: String(idn.address3 ?? ''),
          city: String(idn.city ?? ''),
          state: String(idn.state ?? ''),
          postalCode: String(idn.postalCode ?? ''),
          country: String(idn.country ?? ''),
          birthDate: String(idn.birthDate ?? '')
        }
      };
    } else if (bwType === 5) {
      const ssh = (raw.sshKey ?? {}) as Record<string, unknown>;
      payload = {
        type: 'sshKey',
        name,
        notes,
        reprompt,
        customFields,
        sshKey: {
          privateKey: String(ssh.privateKey ?? ''),
          publicKey: String(ssh.publicKey ?? ''),
          fingerprint: String(ssh.keyFingerprint ?? ssh.fingerprint ?? '')
        }
      };
    }

    if (!payload) {
      skipped += 1;
      continue;
    }

    await createItem({
      userId,
      vaultKey,
      payload,
      folderId: mappedFolderId,
      favorite
    });
    importedItems += 1;
  }

  return { importedItems, importedFolders, skipped };
}

/* ================================================================== *
 *  Locxy Encrypted Backup (Passphrase-wrapped Argon2id + AES-256-GCM)
 * ================================================================== */

export function isLocxyEncryptedBackup(jsonText: string): boolean {
  try {
    const parsed = JSON.parse(jsonText) as { format?: unknown };
    return parsed?.format === 'locxy-encrypted-backup';
  } catch {
    return false;
  }
}

export async function buildEncryptedBackupExport(
  backupPassword: string,
  items: readonly DecryptedVaultItem[],
  folders: readonly DecryptedFolder[]
): Promise<string> {
  if (backupPassword.length < 8) {
    throw new Error('Backup password must be at least 8 characters');
  }

  const plaintextJson = buildPortableJsonExport(items, folders);
  const salt = cryptoEngine.generateSalt(16);
  const kdf: KdfParams = { ...DEFAULT_KDF_PARAMS };
  const { masterKey } = await cryptoEngine.deriveSessionKeys(backupPassword, salt, kdf);

  const backupKey = await cryptoEngine.generateVaultKey();
  const wrappedKey = await cryptoEngine.wrapVaultKey(backupKey, masterKey);
  const encrypted = await cryptoEngine.encryptJson(backupKey, JSON.parse(plaintextJson));

  return JSON.stringify(
    {
      format: 'locxy-encrypted-backup',
      version: 2,
      cipher: 'AES-256-GCM',
      kdf,
      salt,
      wrappedKey: wrappedKey.ciphertext,
      wrappedKeyIv: wrappedKey.iv,
      iv: encrypted.iv,
      ciphertext: encrypted.ciphertext,
      exportedAt: new Date().toISOString()
    },
    null,
    2
  );
}

export async function importLocxyEncryptedBackup(
  userId: string,
  vaultKey: CryptoKey,
  jsonText: string,
  backupPassword: string,
  existingFolders: readonly DecryptedFolder[]
): Promise<ImportSummary> {
  let parsed: {
    format?: unknown;
    version?: number;
    kdf?: KdfParams;
    salt?: string;
    wrappedKey?: string;
    wrappedKeyIv?: string;
    iv?: string;
    ciphertext?: string;
  };

  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Invalid backup JSON file');
  }

  if (parsed.format !== 'locxy-encrypted-backup' || !parsed.iv || !parsed.ciphertext) {
    throw new Error('Corrupted or unrecognized Locxy encrypted backup file');
  }

  let decryptedObj: unknown;

  if (parsed.version === 2) {
    if (!backupPassword) {
      throw new Error('Backup password is required');
    }
    if (!parsed.salt || !parsed.kdf || !parsed.wrappedKey || !parsed.wrappedKeyIv) {
      throw new Error('Backup file is missing key derivation metadata');
    }

    try {
      const { masterKey } = await cryptoEngine.deriveSessionKeys(
        backupPassword,
        parsed.salt,
        parsed.kdf
      );
      const backupKey = await cryptoEngine.unwrapVaultKey(
        { ciphertext: parsed.wrappedKey, iv: parsed.wrappedKeyIv },
        masterKey
      );
      decryptedObj = await cryptoEngine.decryptJson(backupKey, {
        iv: parsed.iv,
        ciphertext: parsed.ciphertext
      });
    } catch {
      throw new Error('Incorrect backup password or corrupted backup file');
    }
  } else {
    // Legacy v1 backups encrypted directly with the account's VaultKey
    try {
      decryptedObj = await cryptoEngine.decryptJson(vaultKey, {
        iv: parsed.iv,
        ciphertext: parsed.ciphertext
      });
    } catch {
      throw new Error(
        'Could not decrypt legacy v1 backup — it was encrypted with a different account VaultKey.'
      );
    }
  }

  return importBitwardenJson(
    userId,
    vaultKey,
    JSON.stringify(decryptedObj),
    existingFolders
  );
}

/* ================================================================== *
 *  Portable JSON Export (Bitwarden-compatible)
 * ================================================================== */

const BW_TYPE_NUM: Record<ItemType, number> = {
  login: 1,
  note: 2,
  card: 3,
  identity: 4,
  sshKey: 5
};

export function buildPortableJsonExport(
  items: readonly DecryptedVaultItem[],
  folders: readonly DecryptedFolder[]
): string {
  const active = items.filter((i) => i.deletedAt === null);

  const exportObj = {
    encrypted: false,
    exportedBy: 'Locxy',
    exportedAt: new Date().toISOString(),
    folders: folders.map((f) => ({ id: f.id, name: f.name })),
    items: active.map((it) => {
      const p = it.payload;
      const base = {
        id: it.id,
        folderId: it.folderId,
        type: BW_TYPE_NUM[it.type],
        name: p.name,
        notes: p.notes,
        favorite: it.favorite,
        reprompt: p.reprompt,
        fields: p.customFields.map((cf) => ({
          name: cf.name,
          value: cf.value,
          type: cf.type === 'hidden' ? 1 : cf.type === 'boolean' ? 2 : 0
        }))
      };

      if (p.type === 'login') return { ...base, login: p.login };
      if (p.type === 'card') return { ...base, card: p.card };
      if (p.type === 'identity') return { ...base, identity: p.identity };
      if (p.type === 'sshKey') return { ...base, sshKey: p.sshKey };
      return { ...base, secureNote: p.secureNote };
    })
  };

  return JSON.stringify(exportObj, null, 2);
}

export function triggerJsonDownload(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}