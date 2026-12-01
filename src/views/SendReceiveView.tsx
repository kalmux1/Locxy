import { AlertCircle, Check, Copy, Lock, ShieldCheck } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Logo } from '@/components/ui/Logo';
import { useClipboard } from '@/hooks/useClipboard';
import { consumeSend, parseFragmentKey } from '@/services/vaultService';
import type { SendPayload } from '@/types/vault';

interface Props {
  sendId: string;
}

export function SendReceiveView({ sendId }: Props) {
  const { copy, wasJustCopied } = useClipboard();
  const [hasKeyFragment] = useState(() => Boolean(parseFragmentKey()));
  const [needsPassword, setNeedsPassword] = useState(false);
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [payload, setPayload] = useState<SendPayload | null>(null);
  const [expiredOrMissing, setExpiredOrMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const attemptDecrypt = async (pw?: string) => {
    setLoading(true);
    setError(null);
    try {
      const result = await consumeSend(sendId, pw);
      if (!result) {
        setExpiredOrMissing(true);
        return;
      }
      setPayload(result);
      // Scrub #key= from browser history once decrypted in memory
      window.history.replaceState(null, '', window.location.pathname);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Decryption failed';
      if (msg === 'Password required') {
        setNeedsPassword(true);
      } else if (needsPassword) {
        setError('Incorrect password or corrupted link.');
      } else {
        setExpiredOrMissing(true);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!hasKeyFragment) {
      setExpiredOrMissing(true);
      return;
    }
    void attemptDecrypt();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sendId]);

  const handlePasswordSubmit = (e: FormEvent) => {
    e.preventDefault();
    void attemptDecrypt(password);
  };

  return (
    <div className="grid min-h-dvh place-items-center bg-canvas px-4 py-10">
      <div className="w-full max-w-lg rounded-2xl border border-line bg-surface p-6 shadow-xl">
        <div className="mb-6 flex items-center gap-3">
          <Logo size="sm" />
          <div>
            <h1 className="text-base font-semibold text-ink">Locxy Encrypted Send</h1>
            <p className="text-xs text-muted">Client-side zero-knowledge decryption</p>
          </div>
        </div>

        {expiredOrMissing && (
          <div className="space-y-4 text-center py-4">
            <AlertCircle className="mx-auto h-10 w-10 text-danger" aria-hidden />
            <h2 className="text-base font-semibold text-ink">Send unavailable</h2>
            <p className="text-sm text-muted">
              This Send has expired, reached its maximum view limit, or is missing its decryption key fragment.
            </p>
            <a
              href="/"
              className="inline-flex h-10 items-center justify-center rounded-lg bg-brand px-4 text-sm font-medium text-brand-ink"
            >
              Open Locxy
            </a>
          </div>
        )}

        {!expiredOrMissing && !payload && needsPassword && (
          <form onSubmit={handlePasswordSubmit} className="space-y-4">
            <div className="flex items-center gap-2 text-sm text-ink">
              <Lock className="h-4 w-4 text-brand" aria-hidden />
              <span>This Send is protected with an additional password.</span>
            </div>
            <Input
              label="Send password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoFocus
              required
            />
            {error && <p className="text-xs text-danger">{error}</p>}
            <Button type="submit" variant="primary" fullWidth loading={loading}>
              Decrypt Send
            </Button>
          </form>
        )}

        {!expiredOrMissing && !payload && !needsPassword && (
          <p className="py-8 text-center text-sm text-muted">Decrypting locally…</p>
        )}

        {payload && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="truncate text-base font-semibold text-ink">{payload.name}</h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-success/15 px-2.5 py-0.5 text-[11px] font-medium text-success">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
                Decrypted
              </span>
            </div>

            <pre className="max-h-72 overflow-y-auto whitespace-pre-wrap break-words rounded-xl border border-line bg-elevated p-3.5 font-mono text-sm text-ink scrollbar-thin">
              {payload.text}
            </pre>

            <div className="flex items-center justify-between gap-3">
              <Button
                variant="primary"
                onClick={() => copy(payload.text, 'Secret')}
              >
                {wasJustCopied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                Copy secret
              </Button>
              <a href="/" className="text-xs text-muted hover:text-ink">
                Go to Locxy →
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}