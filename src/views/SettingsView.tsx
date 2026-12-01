import { Download, ExternalLink, Upload } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { confirmAction } from '@/store/useConfirmStore';
import { changeMasterPassword, signOut } from '@/services/authService';
import {
  buildEncryptedBackupExport,
  buildPortableJsonExport,
  importBitwardenJson,
  importChromeCsv,
  triggerJsonDownload
} from '@/services/importExportService';
import { useTheme } from '@/hooks/useTheme';
import { toast } from '@/store/useToastStore';
import { useVaultStore } from '@/store/useVaultStore';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Logo } from '@/components/ui/Logo';
import { cn } from '@/lib/utils';
import type { AutoLockMinutes, ThemeMode } from '@/types/vault';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-4 md:p-5">
      <h2 className="mb-4 text-sm font-semibold text-ink">{title}</h2>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

function Row({
  label,
  description,
  children
}: {
  label: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <div className="text-sm font-medium text-ink">{label}</div>
        {description && <div className="mt-0.5 text-xs text-muted">{description}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

const selectClass = cn(
  'h-10 rounded-lg border border-line bg-elevated px-3 text-sm text-ink',
  'focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/40'
);

export function SettingsView() {
  const { theme, setTheme } = useTheme();
  const autoLockMinutes = useVaultStore((s) => s.autoLockMinutes);
  const setAutoLockMinutes = useVaultStore((s) => s.setAutoLockMinutes);
  const setSession = useVaultStore((s) => s.setSession);
  const email = useVaultStore((s) => s.user?.email);
  const userId = useVaultStore((s) => s.user?.uid);
  const vaultKey = useVaultStore((s) => s.vaultKey);
  const items = useVaultStore((s) => s.items);
  const folders = useVaultStore((s) => s.folders);
  const lock = useVaultStore((s) => s.lock);
  const signOutLocal = useVaultStore((s) => s.signOutLocal);

  const [oldPw, setOldPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState(false);
  const [pwLoading, setPwLoading] = useState(false);

  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (pwSuccess && (oldPw || newPw || confirmPw)) setPwSuccess(false);
  }, [oldPw, newPw, confirmPw, pwSuccess]);

  const handleChangePw = async (e: FormEvent) => {
    e.preventDefault();
    setPwError(null);
    if (newPw.length < 12) {
      setPwError('New master password must be at least 12 characters');
      return;
    }
    if (newPw !== confirmPw) {
      setPwError('New passwords do not match');
      return;
    }
    setPwLoading(true);
    try {
      const session = await changeMasterPassword(oldPw, newPw);
      setSession({
        user: session.user,
        masterKey: session.masterKey,
        vaultKey: session.vaultKey,
        authHash: session.authHash,
        profile: session.profile
      });
      setOldPw('');
      setNewPw('');
      setConfirmPw('');
      setPwSuccess(true);
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'Could not change master password');
    } finally {
      setPwLoading(false);
    }
  };

  const handleFileImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !userId || !vaultKey) return;

    setImporting(true);
    try {
      const text = await file.text();
      const isJson = file.name.toLowerCase().endsWith('.json') || text.trim().startsWith('{');
      const summary = isJson
        ? await importBitwardenJson(userId, vaultKey, text, folders)
        : await importChromeCsv(userId, vaultKey, text);

      toast.success(
        `Imported ${summary.importedItems} items${summary.importedFolders ? ` and ${summary.importedFolders} folders` : ''}`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setImporting(false);
    }
  };

  const handleEncryptedExport = async () => {
    if (!vaultKey) return;
    try {
      const content = await buildEncryptedBackupExport(vaultKey, items, folders);
      const stamp = new Date().toISOString().slice(0, 10);
      triggerJsonDownload(`locxy-encrypted-backup-${stamp}.json`, content);
      toast.success('Encrypted vault backup downloaded');
    } catch {
      toast.error('Could not generate encrypted export');
    }
  };

  const handlePlaintextExport = async () => {
    const confirmed = await confirmAction({
      title: 'Export unencrypted JSON?',
      message:
        'This downloads a plaintext Bitwarden-compatible JSON file containing all your passwords unencrypted. Delete it securely after migrating.',
      confirmLabel: 'Download plaintext',
      variant: 'warning'
    });
    if (!confirmed) return;

    const content = buildPortableJsonExport(items, folders);
    const stamp = new Date().toISOString().slice(0, 10);
    triggerJsonDownload(`locxy-portable-export-${stamp}.json`, content);
    toast.info('Plaintext JSON exported', 'Delete the file once your migration is complete.');
  };

  const handleSignOut = async () => {
    try {
      await signOut();
    } catch {
      /* ignore */
    }
    signOutLocal();
  };

  return (
    <div className="h-full overflow-y-auto bg-canvas scrollbar-thin">
      <div className="mx-auto max-w-2xl space-y-4 p-4 md:space-y-6 md:p-8">
        <header>
          <h1 className="text-xl font-semibold text-ink md:text-2xl">Settings</h1>
          <p className="mt-1 text-sm text-muted">
            Manage your Locxy preferences, backups, and security.
          </p>
        </header>

        <Section title="Account & appearance">
          <Row label="Email">
            <span className="break-all text-sm text-ink">{email ?? '—'}</span>
          </Row>

          <Row label="Theme">
            <select
              value={theme}
              onChange={(e) => setTheme(e.target.value as ThemeMode)}
              className={selectClass}
              aria-label="Theme"
            >
              <option value="dark">Dark</option>
              <option value="light">Light</option>
              <option value="system">System</option>
            </select>
          </Row>

          <Row
            label="Auto-lock"
            description="Vault locks itself after this much inactivity."
          >
            <select
              value={autoLockMinutes}
              onChange={(e) =>
                setAutoLockMinutes(parseInt(e.target.value, 10) as AutoLockMinutes)
              }
              className={selectClass}
              aria-label="Auto-lock timeout"
            >
              <option value={1}>1 minute</option>
              <option value={5}>5 minutes</option>
              <option value={15}>15 minutes</option>
              <option value={30}>30 minutes</option>
            </select>
          </Row>
        </Section>

        <Section title="Import & export">
          <Row
            label="Import vault"
            description="Supports Bitwarden JSON and Chrome / Edge / Brave CSV. Encrypted locally before upload."
          >
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,.csv,application/json,text/csv"
                onChange={handleFileImport}
                className="hidden"
              />
              <Button
                variant="secondary"
                loading={importing}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="h-4 w-4" />
                Import file
              </Button>
            </>
          </Row>

          <Row
            label="Encrypted backup"
            description="Downloads an AES-256-GCM encrypted JSON snapshot of your active vault."
          >
            <Button variant="secondary" onClick={() => void handleEncryptedExport()}>
              <Download className="h-4 w-4" />
              Export encrypted
            </Button>
          </Row>

          <Row
            label="Portable JSON export"
            description="Unencrypted Bitwarden-compatible JSON for migrating between tools."
          >
            <Button variant="ghost" onClick={handlePlaintextExport}>
              Export plaintext JSON
            </Button>
          </Row>
        </Section>

        <Section title="Change master password">
          <form onSubmit={handleChangePw} className="space-y-3">
            <Input
              label="Current master password"
              type="password"
              autoComplete="current-password"
              value={oldPw}
              onChange={(e) => setOldPw(e.target.value)}
              required
            />
            <Input
              label="New master password"
              type="password"
              autoComplete="new-password"
              placeholder="At least 12 characters"
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
              required
            />
            <Input
              label="Confirm new master password"
              type="password"
              autoComplete="new-password"
              value={confirmPw}
              onChange={(e) => setConfirmPw(e.target.value)}
              required
            />

            {pwError && <p className="text-sm text-danger">{pwError}</p>}
            {pwSuccess && (
              <p className="text-sm text-success">
                Master password changed. All devices will require the new password on
                next unlock.
              </p>
            )}

            <Button type="submit" variant="primary" loading={pwLoading}>
              Change password
            </Button>
          </form>
        </Section>

        <Section title="Session">
          <Row
            label="Lock vault"
            description="Clear keys from memory. Your master password is required to unlock."
          >
            <Button variant="secondary" onClick={lock}>
              Lock now
            </Button>
          </Row>
          <Row label="Sign out" description="Sign out of Locxy on this device.">
            <Button variant="danger" onClick={handleSignOut}>
              Sign out
            </Button>
          </Row>
        </Section>

        <Section title="About">
          <div className="flex items-center gap-3">
            <Logo size="md" />
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-semibold text-ink">Locxy</span>
                <span className="rounded-full bg-brand/15 px-2 py-0.5 font-mono text-[11px] font-medium text-brand">
                  v0.1.0
                </span>
              </div>
              <p className="mt-0.5 text-xs text-muted">
                Zero-knowledge password manager with client-side encryption.
              </p>
            </div>
          </div>

          <Row
            label="Encryption"
            description="All vault entries, folders, and Sends are encrypted locally before sync."
          >
            <span className="font-mono text-xs text-ink">AES-256-GCM · Argon2id</span>
          </Row>

          <Row
            label="Developer"
            description="Designed and built by Kalmux."
          >
            <a
              href="https://kalmux1.github.io/Kalmux-Portfolio/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-elevated px-3 py-1.5 text-xs font-medium text-brand transition hover:bg-raised hover:underline"
            >
              <span>Kalmux Portfolio</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            </a>
          </Row>

          <Row label="Copyright & license">
            <span className="text-xs text-muted">© 2026 Locxy · MIT License</span>
          </Row>
        </Section>
      </div>
    </div>
  );
}