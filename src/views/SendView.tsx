import { Check, Copy, Link2, Lock, Send, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useClipboard } from '@/hooks/useClipboard';
import { createSend, deleteSend, listUserSends, type CreatedSend } from '@/services/vaultService';
import { toast } from '@/store/useToastStore';
import { useVaultStore } from '@/store/useVaultStore';
import { SEND_EXPIRY_MS, type SendExpiryOption, type SendRecord } from '@/types/vault';

interface SessionSendEntry extends CreatedSend {
  name: string;
  expiresAt: number;
  maxViews: number;
}

export function SendView() {
  const userId = useVaultStore((s) => s.user?.uid);
  const { copy, wasJustCopied } = useClipboard();

  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const [expiry, setExpiry] = useState<SendExpiryOption>('1d');
  const [maxViews, setMaxViews] = useState(1);
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const [latestSend, setLatestSend] = useState<SessionSendEntry | null>(null);
  const [sessionSends, setSessionSends] = useState<SessionSendEntry[]>([]);
  const [storedSends, setStoredSends] = useState<SendRecord[]>([]);

  const refreshStoredSends = useCallback(async () => {
    if (!userId) return;
    try {
      const records = await listUserSends(userId);
      setStoredSends(records);
    } catch {
      /* ignore if offline */
    }
  }, [userId]);

  useEffect(() => {
    void refreshStoredSends();
  }, [refreshStoredSends]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!userId || !text.trim()) return;

    setLoading(true);
    try {
      const expiresInMs = SEND_EXPIRY_MS[expiry];
      const created = await createSend({
        userId,
        name: name.trim() || 'Encrypted secret',
        text,
        expiresInMs,
        maxViews,
        password: password.trim() || undefined
      });

      const entry: SessionSendEntry = {
        ...created,
        name: name.trim() || 'Encrypted secret',
        expiresAt: Date.now() + expiresInMs,
        maxViews
      };

      setLatestSend(entry);
      setSessionSends((prev) => [entry, ...prev]);
      setName('');
      setText('');
      setPassword('');
      toast.success('Encrypted Send link created');
      void refreshStoredSends();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create Send');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (sendId: string) => {
    try {
      await deleteSend(sendId);
      setSessionSends((prev) => prev.filter((s) => s.sendId !== sendId));
      setStoredSends((prev) => prev.filter((s) => s.id !== sendId));
      if (latestSend?.sendId === sendId) setLatestSend(null);
      toast.success('Send revoked');
    } catch {
      toast.error('Could not revoke Send');
    }
  };

  const sessionMap = new Map(sessionSends.map((s) => [s.sendId, s]));
  const olderSends = storedSends.filter((r) => !sessionMap.has(r.id));

  return (
    <div className="h-full overflow-y-auto bg-canvas scrollbar-thin">
      <div className="mx-auto max-w-2xl space-y-5 p-4 md:p-8">
        <header>
          <div className="flex items-center gap-2">
            <Send className="h-5 w-5 text-brand" aria-hidden />
            <h1 className="text-xl font-semibold text-ink md:text-2xl">Encrypted Send</h1>
          </div>
          <p className="mt-1 text-sm text-muted">
            End-to-end encrypted ephemeral sharing. The decryption key stays strictly inside the URL <code className="font-mono text-xs text-ink">#key=</code> fragment and is never sent to our servers.
          </p>
        </header>

        {latestSend && (
          <section className="rounded-2xl border border-brand/40 bg-brand/5 p-4 md:p-5">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-brand">
              <Link2 className="h-4 w-4" aria-hidden />
              <span>Shareable link ready ({latestSend.name})</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={latestSend.url}
                onFocus={(e) => e.currentTarget.select()}
                className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 font-mono text-xs text-ink"
              />
              <Button
                variant="primary"
                size="sm"
                onClick={() => copy(latestSend.url, 'Send link')}
              >
                {wasJustCopied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                Copy
              </Button>
            </div>
          </section>
        )}

        <form
          onSubmit={handleCreate}
          className="space-y-4 rounded-2xl border border-line bg-surface p-4 md:p-5"
        >
          <Input
            label="Title (encrypted)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="API key, temporary password, recovery note…"
          />

          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted">
              Secret text (encrypted client-side)
            </label>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={5}
              required
              placeholder="Paste sensitive text to share…"
              className="w-full rounded-lg border border-line bg-elevated p-3 font-mono text-sm text-ink placeholder:text-muted/60 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/40"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted">Expires after</label>
              <select
                value={expiry}
                onChange={(e) => setExpiry(e.target.value as SendExpiryOption)}
                className="h-11 w-full rounded-lg border border-line bg-elevated px-3 text-sm text-ink focus:border-brand focus:outline-none"
              >
                <option value="1h">1 hour</option>
                <option value="1d">1 day</option>
                <option value="3d">3 days</option>
                <option value="7d">7 days</option>
                <option value="30d">30 days</option>
              </select>
            </div>

            <Input
              label="Maximum views"
              type="number"
              min={1}
              max={100}
              value={maxViews}
              onChange={(e) =>
                setMaxViews(Math.max(1, Math.min(100, parseInt(e.target.value, 10) || 1)))
              }
            />
          </div>

          <Input
            label="Optional access password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Leave empty for link-only decryption"
          />

          <Button type="submit" variant="primary" fullWidth loading={loading} disabled={!text.trim()}>
            <Lock className="h-4 w-4" />
            Encrypt & create link
          </Button>
        </form>

        {(sessionSends.length > 0 || olderSends.length > 0) && (
          <section className="rounded-2xl border border-line bg-surface p-4 md:p-5">
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted">
              Active & stored Sends
            </h2>
            <ul className="divide-y divide-line">
              {sessionSends.map((s) => (
                <li key={s.sendId} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-ink">{s.name}</div>
                    <div className="text-xs text-muted">
                      Max {s.maxViews} {s.maxViews === 1 ? 'view' : 'views'} · Expires{' '}
                      {new Date(s.expiresAt).toLocaleString()}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => copy(s.url, 'Send link')}
                    aria-label="Copy link"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-elevated hover:text-ink"
                  >
                    <Copy className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(s.sendId)}
                    aria-label="Revoke Send"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-elevated hover:text-danger"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}

              {olderSends.map((rec) => {
                const expired = rec.expiresAt <= Date.now() || rec.views >= rec.maxViews;
                return (
                  <li key={rec.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-mono text-xs text-ink">
                          Send #{rec.id.slice(0, 8)}
                        </span>
                        {expired && (
                          <span className="rounded bg-danger/15 px-1.5 py-0.5 text-[10px] font-medium text-danger">
                            Exhausted / Expired
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-muted">
                        {rec.views} / {rec.maxViews} views · Expires{' '}
                        {new Date(rec.expiresAt).toLocaleString()}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDelete(rec.id)}
                      aria-label="Revoke Send"
                      title="Delete Send record"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-elevated hover:text-danger"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}