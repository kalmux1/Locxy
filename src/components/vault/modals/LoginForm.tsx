import { ClipboardPaste, Eye, EyeOff, Plus, Trash2, X } from 'lucide-react';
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
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>(
    initial?.login.recoveryCodes ?? []
  );
  const [revealCodes, setRevealCodes] = useState(false);
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteDraft, setPasteDraft] = useState('');
  const [uris, setUris] = useState<LoginUri[]>(
    initial?.login.uris.length ? initial.login.uris : [newUri()]
  );
  const [notes, setNotes] = useState(initial?.notes ?? '');

  useEffect(() => {
    const cleanedCodes = recoveryCodes.map((c) => c.trim()).filter(Boolean);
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
        recoveryCodes: cleanedCodes,
        uris: uris.filter((u) => u.uri.trim().length > 0),
        passwordRevisionDate: initial?.login.passwordRevisionDate ?? null
      }
    };
    onChange(payload, name.trim().length > 0);
  }, [name, username, password, totp, recoveryCodes, uris, notes, initial, onChange]);

  const updateUri = (i: number, patch: Partial<LoginUri>) => {
    setUris((prev) => prev.map((u, j) => (j === i ? { ...u, ...patch } : u)));
  };

  const updateCode = (i: number, value: string) => {
    setRecoveryCodes((prev) => prev.map((c, j) => (j === i ? value : c)));
  };

  const removeCode = (i: number) => {
    setRecoveryCodes((prev) => prev.filter((_, j) => j !== i));
  };

  const handleBulkPasteAdd = () => {
    const parsed = pasteDraft
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parsed.length > 0) {
      setRecoveryCodes((prev) => [...prev.filter((c) => c.trim().length > 0), ...parsed]);
      setRevealCodes(true);
    }
    setPasteDraft('');
    setShowPasteBox(false);
  };

  const nonEmptyCount = recoveryCodes.filter((c) => c.trim().length > 0).length;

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

      {/* 2FA Recovery Codes */}
      <div className="rounded-xl border border-line bg-elevated/40 p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-muted">Recovery codes</span>
            {nonEmptyCount > 0 && (
              <span className="rounded-full bg-brand/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-brand">
                {nonEmptyCount}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {recoveryCodes.length > 0 && (
              <button
                type="button"
                onClick={() => setRevealCodes((v) => !v)}
                className="inline-flex items-center gap-1 text-xs text-muted hover:text-ink"
              >
                {revealCodes ? (
                  <>
                    <EyeOff className="h-3.5 w-3.5" /> Hide
                  </>
                ) : (
                  <>
                    <Eye className="h-3.5 w-3.5" /> Show
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowPasteBox((v) => !v)}
              className="inline-flex items-center gap-1 text-xs text-brand hover:underline"
            >
              <ClipboardPaste className="h-3 w-3" /> Paste list
            </button>
            <button
              type="button"
              onClick={() => {
                setRecoveryCodes((prev) => [...prev, '']);
                setRevealCodes(true);
              }}
              className="inline-flex items-center gap-0.5 text-xs text-brand hover:underline"
            >
              <Plus className="h-3 w-3" /> Add
            </button>
          </div>
        </div>

        {showPasteBox && (
          <div className="mb-2.5 space-y-2 rounded-lg border border-line bg-surface p-2.5">
            <textarea
              value={pasteDraft}
              onChange={(e) => setPasteDraft(e.target.value)}
              rows={3}
              autoFocus
              placeholder="Paste multiple backup codes (one per line, space, or comma-separated)…"
              className="w-full rounded-lg border border-line bg-elevated p-2 font-mono text-xs text-ink placeholder:text-muted/60 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/40"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowPasteBox(false);
                  setPasteDraft('');
                }}
                className="rounded-lg px-2.5 py-1 text-xs text-muted hover:bg-elevated hover:text-ink"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleBulkPasteAdd}
                disabled={!pasteDraft.trim()}
                className="rounded-lg bg-brand px-3 py-1 text-xs font-medium text-brand-ink hover:bg-brand/90 disabled:opacity-40"
              >
                Add codes
              </button>
            </div>
          </div>
        )}

        {recoveryCodes.length === 0 && !showPasteBox ? (
          <p className="text-[11px] text-muted/80">
            Optional — store one-time 2FA backup codes encrypted alongside this login.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {recoveryCodes.map((code, i) => (
              <div key={i} className="flex items-center gap-1.5">
                <input
                  type={revealCodes ? 'text' : 'password'}
                  value={code}
                  onChange={(e) => updateCode(i, e.target.value)}
                  placeholder={`Code ${i + 1}`}
                  className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-elevated px-2.5 font-mono text-xs text-ink placeholder:text-muted/50 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/40"
                />
                <button
                  type="button"
                  onClick={() => removeCode(i)}
                  aria-label={`Remove recovery code ${i + 1}`}
                  className="inline-flex h-9 w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-elevated hover:text-danger"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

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