import { CopyButton } from '../CopyButton';
import type { DecryptedVaultItem, SshKeyItemPayload } from '@/types/vault';

interface Props {
  item: DecryptedVaultItem & { payload: SshKeyItemPayload };
}

export function SshKeyDetail({ item }: Props) {
  const { sshKey } = item.payload;
  return (
    <div className="space-y-3">
      {sshKey.fingerprint && (
        <section className="rounded-lg border border-line bg-surface p-4">
          <div className="mb-1 text-[10px] uppercase tracking-wider text-muted">Fingerprint</div>
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 break-all font-mono text-xs text-ink">
              {sshKey.fingerprint}
            </code>
            <CopyButton value={sshKey.fingerprint} label="Fingerprint" />
          </div>
        </section>
      )}

      {sshKey.publicKey && (
        <section className="rounded-lg border border-line bg-surface p-4">
          <div className="mb-2 flex items-center justify-between">
            <div className="text-[10px] uppercase tracking-wider text-muted">Public key</div>
            <CopyButton value={sshKey.publicKey} label="Public key" />
          </div>
          <pre className="whitespace-pre-wrap break-all font-mono text-xs text-ink">
            {sshKey.publicKey}
          </pre>
        </section>
      )}

      {sshKey.privateKey && (
        <section className="rounded-lg border border-line bg-surface p-4">
          <div className="mb-2 flex items-center justify-between">
            <div className="text-[10px] uppercase tracking-wider text-muted">Private key</div>
            <CopyButton value={sshKey.privateKey} label="Private key" />
          </div>
          <pre className="whitespace-pre-wrap break-all font-mono text-xs text-ink">
            {sshKey.privateKey}
          </pre>
        </section>
      )}
    </div>
  );
}