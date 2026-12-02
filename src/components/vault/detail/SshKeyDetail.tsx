import { Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';

import { CopyButton } from '../CopyButton';
import type { DecryptedVaultItem, SshKeyItemPayload } from '@/types/vault';

interface Props {
  item: DecryptedVaultItem & { payload: SshKeyItemPayload };
  onRequestUnlock?: (reason: string) => Promise<boolean>;
}

export function SshKeyDetail({ item, onRequestUnlock }: Props) {
  const { sshKey } = item.payload;
  const [revealPrivate, setRevealPrivate] = useState(false);

  const authorize = async (reason: string): Promise<boolean> => {
    if (!onRequestUnlock) return true;
    return onRequestUnlock(reason);
  };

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
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={async () => {
                  if (revealPrivate) {
                    setRevealPrivate(false);
                    return;
                  }
                  if (await authorize('reveal private key')) setRevealPrivate(true);
                }}
                className="inline-flex h-8 items-center gap-1 rounded px-2 text-xs text-brand hover:bg-elevated"
              >
                {revealPrivate ? (
                  <>
                    <EyeOff className="h-3.5 w-3.5" /> Hide
                  </>
                ) : (
                  <>
                    <Eye className="h-3.5 w-3.5" /> Show
                  </>
                )}
              </button>
              <CopyButton
                value={sshKey.privateKey}
                label="Private key"
                onBeforeCopy={() => authorize('copy private key')}
              />
            </div>
          </div>
          <pre className="whitespace-pre-wrap break-all font-mono text-xs text-ink">
            {revealPrivate ? sshKey.privateKey : '••••••••••••••••••••••••••••••••'}
          </pre>
        </section>
      )}
    </div>
  );
}