import { useEffect, useState } from 'react';

import { Input } from '@/components/ui/Input';
import type { SshKeyItemPayload } from '@/types/vault';

type FullPayload = SshKeyItemPayload;

interface Props {
  initial: SshKeyItemPayload | null;
  onChange: (payload: FullPayload, valid: boolean) => void;
}

export function SshKeyForm({ initial, onChange }: Props) {
  const [name, setName] = useState(initial?.name ?? '');
  const [privateKey, setPrivateKey] = useState(initial?.sshKey.privateKey ?? '');
  const [publicKey, setPublicKey] = useState(initial?.sshKey.publicKey ?? '');
  const [fingerprint, setFingerprint] = useState(initial?.sshKey.fingerprint ?? '');
  const [notes, setNotes] = useState(initial?.notes ?? '');

  useEffect(() => {
    const payload: FullPayload = {
      type: 'sshKey',
      name,
      notes,
      reprompt: initial?.reprompt ?? 0,
      customFields: initial?.customFields ?? [],
      sshKey: { privateKey, publicKey, fingerprint }
    };
    onChange(payload, name.trim().length > 0);
  }, [name, privateKey, publicKey, fingerprint, notes, initial, onChange]);

  return (
    <div className="space-y-3">
      <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} required />
      <Input
        label="Fingerprint"
        value={fingerprint}
        onChange={(e) => setFingerprint(e.target.value)}
        placeholder="SHA256:…"
      />
      <div>
        <label className="mb-1 block text-xs font-medium text-muted">Public key</label>
        <textarea
          value={publicKey}
          onChange={(e) => setPublicKey(e.target.value)}
          rows={3}
          placeholder="ssh-ed25519 AAAA… user@host"
          className="w-full rounded-lg border border-line bg-elevated p-2 font-mono text-xs text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/40"
        />
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-muted">Private key</label>
        <textarea
          value={privateKey}
          onChange={(e) => setPrivateKey(e.target.value)}
          rows={6}
          placeholder="-----BEGIN OPENSSH PRIVATE KEY-----"
          className="w-full rounded-lg border border-line bg-elevated p-2 font-mono text-xs text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/40"
        />
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-muted">Notes</label>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={2}
          className="w-full rounded-lg border border-line bg-elevated p-2 text-sm text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/40"
        />
      </div>
    </div>
  );
}