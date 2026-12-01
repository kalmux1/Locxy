import { Copy } from 'lucide-react';
import { useEffect, useState } from 'react';

import { tryComputeTotp } from '@/crypto/totp';
import { toast } from '@/store/useToastStore';
import { cn } from '@/lib/utils';
import type { TotpCode } from '@/types/vault';

const CLEAR_DELAY_MS = 30_000;
const RADIUS = 14;
const CIRC = 2 * Math.PI * RADIUS;

interface Props {
  raw: string;
}

export function TotpRing({ raw }: Props) {
  const [code, setCode] = useState<TotpCode | null>(null);
  const [error, setError] = useState(false);
  const [copiedAt, setCopiedAt] = useState(0);

  useEffect(() => {
    if (!raw) return;
    let cancelled = false;
    const tick = () => {
      if (cancelled) return;
      try {
        setCode(tryComputeTotp(raw));
        setError(false);
      } catch {
        setCode(null);
        setError(true);
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [raw]);

  if (!raw) return null;

  if (error) {
    return (
      <div className="rounded-lg border border-danger/30 bg-danger/5 px-3 py-2 text-xs text-danger">
        Invalid TOTP secret — check that it's a valid base32 string or otpauth:// URI.
      </div>
    );
  }
  if (!code) return null;

  const fraction = Math.max(0, Math.min(1, code.remaining / code.period));
  const dash = CIRC * fraction;
  const urgent = code.remaining <= 5;
  const wasJustCopied = copiedAt > 0 && Date.now() - copiedAt < 1500;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code.code);
      setCopiedAt(Date.now());
      toast.success('TOTP code copied — clears in 30 s');
      setTimeout(() => {
        navigator.clipboard.writeText('').catch(() => {});
      }, CLEAR_DELAY_MS);
    } catch {
      toast.error('Could not copy');
    }
  };

  const mid = Math.ceil(code.code.length / 2);

  return (
    <div className="flex items-center gap-3 rounded-lg border border-line bg-elevated px-3 py-2">
      <div className="relative h-9 w-9 shrink-0">
        <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90" aria-hidden>
          <circle
            cx="18" cy="18" r={RADIUS} fill="none"
            stroke="currentColor" strokeOpacity="0.15" strokeWidth="3"
            className="text-ink"
          />
          <circle
            cx="18" cy="18" r={RADIUS} fill="none"
            strokeWidth="3" strokeLinecap="round"
            stroke="currentColor"
            strokeDasharray={`${dash} ${CIRC}`}
            className={urgent ? 'text-danger' : 'text-brand'}
          />
        </svg>
        <span
          className={cn(
            'absolute inset-0 flex items-center justify-center text-[10px] font-semibold tabular-nums',
            urgent ? 'text-danger' : 'text-ink'
          )}
        >
          {code.remaining}
        </span>
      </div>

      <div className="min-w-0 flex-1">
        <div className="text-[10px] uppercase tracking-wide text-muted">
          Authenticator code
        </div>
        <div className="font-mono text-lg font-semibold tracking-wider text-ink">
          {code.code.slice(0, mid)}
          <span className="mx-1 text-muted"> </span>
          {code.code.slice(mid)}
        </div>
      </div>

      <button
        type="button"
        onClick={handleCopy}
        aria-label="Copy TOTP code"
        className="inline-flex h-8 w-8 items-center justify-center rounded text-muted hover:bg-surface hover:text-ink"
      >
        {wasJustCopied ? (
          <span className="text-xs font-bold text-success">✓</span>
        ) : (
          <Copy className="h-4 w-4" />
        )}
      </button>
    </div>
  );
}