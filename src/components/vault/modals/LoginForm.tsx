import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';

import { Input } from '@/components/ui/Input';
import type { LoginItemPayload, LoginUri, UriMatch } from '@/types/vault';

type FullPayload = LoginItemPayload;

interface Props {
  initial: LoginItemPayload | null;
  onChange: (payload: FullPayload, valid: boolean) => void;
}

const newUri = (): LoginUri => ({ uri: '', match: 'domain' });

export function LoginForm({ initial, onChange }: Props) {
  const [name, setName] = useState(initial?.name ?? '');
  const [username, setUsername] = useState(initial?.login.username ?? '');
  const [password, setPassword] = useState(initial?.login.password ?? '');
  const [totp, setTotp] = useState(initial?.login.totp ?? '');
  const [uris, setUris] = useState<LoginUri[]>(
    initial?.login.uris.length ? initial.login.uris : [newUri()]
  );
  const [notes, setNotes] = useState(initial?.notes ?? '');

  useEffect(() => {
    const payload: FullPayload = {
      type: 'login',
      name,
      notes,
      reprompt: initial?.reprompt ?? 0,
      customFields: initial?.customFields ?? [],
      login: {
        username,
        password,
        totp,
        uris: uris.filter((u) => u.uri.trim().length > 0),
        passwordRevisionDate: initial?.login.passwordRevisionDate ?? null
      }
    };
    onChange(payload, name.trim().length > 0);
  }, [name, username, password, totp, uris, notes, initial, onChange]);

  const updateUri = (i: number, patch: Partial<LoginUri>) => {
    setUris((prev) => prev.map((u, j) => (j === i ? { ...u, ...patch } : u)));
  };

  return (
    <div className="space-y-3">
      <Input
        label="Name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="GitHub, Gmail, etc."
        required
      />
      <Input label="Username" value={username} onChange={(e) => setUsername(e.target.value)} />
      <Input
        label="Password"
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <Input
        label="TOTP secret"
        value={totp}
        onChange={(e) => setTotp(e.target.value)}
        placeholder="otpauth:// URI or base32 secret (optional)"
      />

      <div>
        <div className="mb-1 flex items-center justify-between">
          <span className="text-xs font-medium text-muted">Websites</span>
          <button
            type="button"
            onClick={() => setUris((u) => [...u, newUri()])}
            className="inline-flex items-center gap-0.5 text-xs text-brand hover:underline"
          >
            <Plus className="h-3 w-3" /> Add
          </button>
        </div>
        <div className="space-y-2">
          {uris.map((u, i) => (
            <div key={i} className="flex gap-2">
              <input
                type="url"
                value={u.uri}
                onChange={(e) => updateUri(i, { uri: e.target.value })}
                placeholder="https://example.com"
                className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-elevated px-3 text-sm text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/40"
              />
              <select
                value={u.match}
                onChange={(e) => updateUri(i, { match: e.target.value as UriMatch })}
                aria-label="URI match strategy"
                className="h-10 rounded-lg border border-line bg-elevated px-2 text-xs text-ink focus:border-brand focus:outline-none"
              >
                <option value="domain">Domain</option>
                <option value="host">Host</option>
                <option value="startsWith">Starts with</option>
                <option value="exact">Exact</option>
                <option value="regex">Regex</option>
              </select>
              {uris.length > 1 && (
                <button
                  type="button"
                  onClick={() => setUris((prev) => prev.filter((_, j) => j !== i))}
                  aria-label="Remove website"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-elevated hover:text-danger"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      <div>
        <label className="mb-1 block text-xs font-medium text-muted">Notes</label>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          className="w-full rounded-lg border border-line bg-elevated p-2 text-sm text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/40"
        />
      </div>
    </div>
  );
}