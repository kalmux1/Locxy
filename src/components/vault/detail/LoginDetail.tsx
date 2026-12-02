import { Check, Copy, ExternalLink, Eye, EyeOff, KeyRound, User } from 'lucide-react';
import { useState } from 'react';

import { useClipboard } from '@/hooks/useClipboard';
import { CopyButton } from '../CopyButton';
import { TotpRing } from '../TotpRing';
import type { DecryptedVaultItem, LoginItemPayload } from '@/types/vault';

interface Props {
  item: DecryptedVaultItem & { payload: LoginItemPayload };
  onRequestUnlock?: (reason: string) => Promise<boolean>;
}

function hostOf(uri: string): string {
  try {
    return new URL(uri).host || uri;
  } catch {
    return uri;
  }
}

export function LoginDetail({ item, onRequestUnlock }: Props) {
  const { login } = item.payload;
  const { copy } = useClipboard();
  const [revealPw, setRevealPw] = useState(false);
  const [revealCodes, setRevealCodes] = useState(false);
  const [copiedCodeIdx, setCopiedCodeIdx] = useState<number | null>(null);

  const masked = '•'.repeat(12);
  const recoveryCodes = (login.recoveryCodes ?? []).filter((c) => c.trim().length > 0);

  const authorize = async (reason: string): Promise<boolean> => {
    if (!onRequestUnlock) return true;
    return onRequestUnlock(reason);
  };

  const handleTogglePassword = async () => {
    if (revealPw) {
      setRevealPw(false);
      return;
    }
    if (await authorize('reveal this password')) {
      setRevealPw(true);
    }
  };

  const handleToggleCodes = async () => {
    if (revealCodes) {
      setRevealCodes(false);
      return;
    }
    if (await authorize('reveal recovery codes')) {
      setRevealCodes(true);
    }
  };

  const handleCopySingleCode = async (code: string, idx: number) => {
    if (!(await authorize('copy a recovery code'))) return;
    await copy(code, 'Recovery code');
    setCopiedCodeIdx(idx);
    window.setTimeout(() => {
      setCopiedCodeIdx((prev) => (prev === idx ? null : prev));
    }, 1500);
  };

  return (
    <div className="space-y-4">
      <section className="rounded-lg border border-line bg-surface p-4">
        <div className="space-y-3">
          <div>
            <div className="mb-1 text-[10px] uppercase tracking-wider text-muted">Username</div>
            <div className="flex items-center gap-2">
              <User className="h-4 w-4 shrink-0 text-muted" aria-hidden />
              <span className="min-w-0 flex-1 truncate text-sm text-ink">
                {login.username || '—'}
              </span>
              {login.username && <CopyButton value={login.username} label="Username" />}
            </div>
          </div>

          <div>
            <div className="mb-1 text-[10px] uppercase tracking-wider text-muted">Password</div>
            <div className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate font-mono text-sm text-ink">
                {revealPw ? login.password : masked}
              </span>
              <button
                type="button"
                onClick={() => void handleTogglePassword()}
                aria-label={revealPw ? 'Hide password' : 'Show password'}
                className="inline-flex h-8 w-8 items-center justify-center rounded text-muted hover:bg-elevated hover:text-ink"
              >
                {revealPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
              {login.password && (
                <CopyButton
                  value={login.password}
                  label="Password"
                  onBeforeCopy={() => authorize('copy this password')}
                />
              )}
            </div>
          </div>

          {login.totp && <TotpRing raw={login.totp} />}
        </div>
      </section>

      {recoveryCodes.length > 0 && (
        <section className="rounded-lg border border-line bg-surface p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <KeyRound className="h-3.5 w-3.5 text-brand" aria-hidden />
              <h3 className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                Recovery codes ({recoveryCodes.length})
              </h3>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => void handleToggleCodes()}
                className="inline-flex h-7 items-center gap-1 rounded px-2 text-xs text-brand hover:bg-elevated"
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
              <CopyButton
                value={recoveryCodes.join('\n')}
                label="All recovery codes"
                onBeforeCopy={() => authorize('copy all recovery codes')}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {recoveryCodes.map((code, idx) => (
              <button
                key={`${idx}-${code}`}
                type="button"
                onClick={() => void handleCopySingleCode(code, idx)}
                title="Click to copy recovery code"
                className="group flex items-center justify-between gap-2 rounded-lg border border-line bg-elevated/70 px-3 py-2 text-left transition hover:border-brand/50 hover:bg-elevated"
              >
                <span className="truncate font-mono text-xs text-ink">
                  {revealCodes ? code : '••••-••••'}
                </span>
                {copiedCodeIdx === idx ? (
                  <Check className="h-3.5 w-3.5 shrink-0 text-success" aria-hidden />
                ) : (
                  <Copy
                    className="h-3.5 w-3.5 shrink-0 text-muted opacity-60 transition-opacity group-hover:opacity-100"
                    aria-hidden
                  />
                )}
              </button>
            ))}
          </div>
        </section>
      )}

      {login.uris.length > 0 && (
        <section className="rounded-lg border border-line bg-surface p-4">
          <h3 className="mb-3 text-[10px] uppercase tracking-wider text-muted">Websites</h3>
          <ul className="space-y-1">
            {login.uris.map((u, i) => (
              <li key={i} className="flex items-center gap-2">
                <a
                  href={u.uri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-w-0 flex-1 items-center gap-1.5 truncate text-sm text-brand hover:underline"
                >
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  <span className="truncate">{hostOf(u.uri)}</span>
                </a>
                <CopyButton value={u.uri} label="URL" />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}