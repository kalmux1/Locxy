import { cryptoEngine } from '@/crypto/engine';
import { createFolder, createItem, type VaultItemPayloadInput } from '@/services/vaultService';
import type {
  CardBrand,
  CustomField,
  DecryptedFolder,
  DecryptedVaultItem,
  ItemType,
  LoginUri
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
          birthDate: ''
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
 *  Export (Encrypted Backup & Bitwarden-compatible JSON)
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

export async function buildEncryptedBackupExport(
  vaultKey: CryptoKey,
  items: readonly DecryptedVaultItem[],
  folders: readonly DecryptedFolder[]
): Promise<string> {
  const plaintextJson = buildPortableJsonExport(items, folders);
  const encrypted = await cryptoEngine.encryptJson(vaultKey, JSON.parse(plaintextJson));

  return JSON.stringify(
    {
      format: 'locxy-encrypted-backup',
      version: 1,
      cipher: 'AES-256-GCM',
      exportedAt: new Date().toISOString(),
      iv: encrypted.iv,
      ciphertext: encrypted.ciphertext
    },
    null,
    2
  );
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