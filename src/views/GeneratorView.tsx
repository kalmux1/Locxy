import { Check, Copy, RefreshCw, Shield, Wand2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

import {
  generatePassphrase,
  generatePassword,
  generateUsername,
  passphraseEntropyBits,
  passwordEntropyBits
} from '@/crypto/generator';
import { useClipboard } from '@/hooks/useClipboard';
import { cn } from '@/lib/utils';
import {
  DEFAULT_PASSPHRASE_OPTIONS,
  DEFAULT_PASSWORD_OPTIONS,
  DEFAULT_USERNAME_OPTIONS,
  type PassphraseGeneratorOptions,
  type PasswordGeneratorOptions,
  type UsernameGeneratorOptions,
  type UsernameStyle
} from '@/types/vault';

type Tab = 'password' | 'passphrase' | 'username';

interface HistoryEntry {
  id: string;
  value: string;
  kind: Tab;
  createdAt: number;
}

function strengthBadge(bits: number): { label: string; color: string; barWidth: string } {
  if (bits >= 90) return { label: 'Very strong', color: 'text-success bg-success/15', barWidth: 'w-full bg-success' };
  if (bits >= 65) return { label: 'Strong', color: 'text-brand bg-brand/15', barWidth: 'w-3/4 bg-brand' };
  if (bits >= 45) return { label: 'Fair', color: 'text-warning bg-warning/15', barWidth: 'w-1/2 bg-warning' };
  return { label: 'Weak', color: 'text-danger bg-danger/15', barWidth: 'w-1/4 bg-danger' };
}

export function GeneratorView() {
  const [tab, setTab] = useState<Tab>('password');
  const [pwOpts, setPwOpts] = useState<PasswordGeneratorOptions>(DEFAULT_PASSWORD_OPTIONS);
  const [ppOpts, setPpOpts] = useState<PassphraseGeneratorOptions>(DEFAULT_PASSPHRASE_OPTIONS);
  const [userOpts, setUserOpts] = useState<UsernameGeneratorOptions>(DEFAULT_USERNAME_OPTIONS);

  const [output, setOutput] = useState('');
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const { copy, wasJustCopied } = useClipboard();

  const regenerate = useCallback(() => {
    let next = '';
    if (tab === 'password') next = generatePassword(pwOpts);
    else if (tab === 'passphrase') next = generatePassphrase(ppOpts);
    else next = generateUsername(userOpts);

    setOutput(next);
    setHistory((prev) => [
      { id: crypto.randomUUID(), value: next, kind: tab, createdAt: Date.now() },
      ...prev.slice(0, 14)
    ]);
  }, [tab, pwOpts, ppOpts, userOpts]);

  useEffect(() => {
    regenerate();
  }, [regenerate]);

  const bits =
    tab === 'password'
      ? passwordEntropyBits(pwOpts)
      : tab === 'passphrase'
        ? passphraseEntropyBits(ppOpts)
        : null;

  const badge = bits !== null ? strengthBadge(bits) : null;

  const togglePwClass = (key: 'uppercase' | 'lowercase' | 'numbers' | 'symbols') => {
    const next = { ...pwOpts, [key]: !pwOpts[key] };
    if (!next.uppercase && !next.lowercase && !next.numbers && !next.symbols) return;
    setPwOpts(next);
  };

  return (
    <div className="h-full overflow-y-auto bg-canvas scrollbar-thin">
      <div className="mx-auto max-w-2xl space-y-5 p-4 md:p-8">
        <header>
          <div className="flex items-center gap-2">
            <Wand2 className="h-5 w-5 text-brand" aria-hidden />
            <h1 className="text-xl font-semibold text-ink md:text-2xl">Generator</h1>
          </div>
          <p className="mt-1 text-sm text-muted">
            Cryptographically random secrets generated locally via OS CSPRNG.
          </p>
        </header>

        {/* Mode selector */}
        <div className="grid grid-cols-3 gap-1 rounded-xl border border-line bg-surface p-1">
          {(['password', 'passphrase', 'username'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={cn(
                'h-9 rounded-lg text-xs font-medium capitalize transition-colors sm:text-sm',
                tab === t
                  ? 'bg-brand text-brand-ink'
                  : 'text-muted hover:bg-elevated hover:text-ink'
              )}
            >
              {t}
            </button>
          ))}
        </div>

        {/* Output box */}
        <section className="rounded-2xl border border-line bg-surface p-4 md:p-5">
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1 break-all rounded-xl border border-line bg-elevated px-3.5 py-3 font-mono text-base text-ink sm:text-lg">
              {output}
            </div>
            <button
              type="button"
              onClick={regenerate}
              aria-label="Regenerate"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-elevated text-muted hover:bg-raised hover:text-ink"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => copy(output, tab === 'username' ? 'Username' : 'Secret')}
              aria-label="Copy generated value"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand text-brand-ink hover:bg-brand/90"
            >
              {wasJustCopied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            </button>
          </div>

          {badge && bits !== null && (
            <div className="mt-3 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className={cn('inline-flex items-center gap-1 rounded px-2 py-0.5 font-medium', badge.color)}>
                  <Shield className="h-3 w-3" aria-hidden />
                  {badge.label}
                </span>
                <span className="font-mono text-muted">~{bits} bits entropy</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-elevated">
                <div className={cn('h-full rounded-full transition-all duration-300', badge.barWidth)} />
              </div>
            </div>
          )}
        </section>

        {/* Options */}
        <section className="rounded-2xl border border-line bg-surface p-4 md:p-5">
          {tab === 'password' && (
            <div className="space-y-4">
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-medium text-muted">Length</span>
                  <span className="font-mono font-semibold text-ink">{pwOpts.length}</span>
                </div>
                <input
                  type="range"
                  min={8}
                  max={64}
                  value={pwOpts.length}
                  onChange={(e) =>
                    setPwOpts((o) => ({ ...o, length: parseInt(e.target.value, 10) }))
                  }
                  className="w-full accent-brand"
                />
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {(
                  [
                    ['uppercase', 'Uppercase (A–Z)'],
                    ['lowercase', 'Lowercase (a–z)'],
                    ['numbers', 'Numbers (0–9)'],
                    ['symbols', 'Symbols (!@#$…)']
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex cursor-pointer items-center justify-between rounded-xl border border-line bg-elevated px-3 py-2.5 text-sm text-ink"
                  >
                    <span>{label}</span>
                    <input
                      type="checkbox"
                      checked={pwOpts[key]}
                      onChange={() => togglePwClass(key)}
                      className="h-4 w-4 accent-brand"
                    />
                  </label>
                ))}
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-line bg-elevated px-3 py-2.5 text-sm text-ink">
                <span>Avoid ambiguous characters (0, O, 1, l, I)</span>
                <input
                  type="checkbox"
                  checked={pwOpts.avoidAmbiguous}
                  onChange={(e) =>
                    setPwOpts((o) => ({ ...o, avoidAmbiguous: e.target.checked }))
                  }
                  className="h-4 w-4 accent-brand"
                />
              </label>
            </div>
          )}

          {tab === 'passphrase' && (
            <div className="space-y-4">
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-medium text-muted">Word count</span>
                  <span className="font-mono font-semibold text-ink">{ppOpts.words} words</span>
                </div>
                <input
                  type="range"
                  min={3}
                  max={10}
                  value={ppOpts.words}
                  onChange={(e) =>
                    setPpOpts((o) => ({ ...o, words: parseInt(e.target.value, 10) }))
                  }
                  className="w-full accent-brand"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">Separator</label>
                  <select
                    value={ppOpts.separator}
                    onChange={(e) => setPpOpts((o) => ({ ...o, separator: e.target.value }))}
                    className="h-10 w-full rounded-lg border border-line bg-elevated px-3 text-sm text-ink"
                  >
                    <option value="-">Hyphen (-)</option>
                    <option value=".">Dot (.)</option>
                    <option value="_">Underscore (_)</option>
                    <option value=" ">Space</option>
                  </select>
                </div>

                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-line bg-elevated px-3 py-2 text-sm text-ink sm:mt-5">
                  <span>Capitalize</span>
                  <input
                    type="checkbox"
                    checked={ppOpts.capitalize}
                    onChange={(e) =>
                      setPpOpts((o) => ({ ...o, capitalize: e.target.checked }))
                    }
                    className="h-4 w-4 accent-brand"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-line bg-elevated px-3 py-2 text-sm text-ink sm:mt-5">
                  <span>Include number</span>
                  <input
                    type="checkbox"
                    checked={ppOpts.includeNumber}
                    onChange={(e) =>
                      setPpOpts((o) => ({ ...o, includeNumber: e.target.checked }))
                    }
                    className="h-4 w-4 accent-brand"
                  />
                </label>
              </div>
            </div>
          )}

          {tab === 'username' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">Style</label>
                  <select
                    value={userOpts.style}
                    onChange={(e) =>
                      setUserOpts((o) => ({ ...o, style: e.target.value as UsernameStyle }))
                    }
                    className="h-10 w-full rounded-lg border border-line bg-elevated px-3 text-sm text-ink"
                  >
                    <option value="email">Email alias</option>
                    <option value="word">Random words + number</option>
                    <option value="alias">Unique handle</option>
                  </select>
                </div>

                {userOpts.style === 'email' && (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted">Domain</label>
                    <input
                      type="text"
                      value={userOpts.domain}
                      onChange={(e) => setUserOpts((o) => ({ ...o, domain: e.target.value }))}
                      placeholder="locxy.me"
                      className="h-10 w-full rounded-lg border border-line bg-elevated px-3 text-sm text-ink focus:border-brand focus:outline-none"
                    />
                  </div>
                )}
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-line bg-elevated px-3 py-2.5 text-sm text-ink">
                <span>Capitalize words</span>
                <input
                  type="checkbox"
                  checked={userOpts.capitalize}
                  onChange={(e) =>
                    setUserOpts((o) => ({ ...o, capitalize: e.target.checked }))
                  }
                  className="h-4 w-4 accent-brand"
                />
              </label>
            </div>
          )}
        </section>

        {/* Session history (RAM only) */}
        {history.length > 1 && (
          <section className="rounded-2xl border border-line bg-surface p-4 md:p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
                Session history (RAM only)
              </h2>
              <button
                type="button"
                onClick={() => setHistory((h) => h.slice(0, 1))}
                className="text-xs text-muted hover:text-ink"
              >
                Clear
              </button>
            </div>
            <ul className="divide-y divide-line">
              {history.slice(1).map((entry) => (
                <li key={entry.id} className="flex items-center gap-2 py-2">
                  <span className="min-w-0 flex-1 truncate font-mono text-xs text-ink">
                    {entry.value}
                  </span>
                  <button
                    type="button"
                    onClick={() => copy(entry.value, 'Secret')}
                    aria-label="Copy history item"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded text-muted hover:bg-elevated hover:text-ink"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}