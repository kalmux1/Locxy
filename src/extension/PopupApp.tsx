import {
  AlertCircle,
  Check,
  Dices,
  ExternalLink,
  Globe,
  KeyRound,
  Lock,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  User,
  Wand2
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';

import logoSrc from '@/assets/locxy-logo.png';
import { cryptoEngine } from '@/crypto/engine';
import { generatePassword } from '@/crypto/generator';
import { db } from '@/lib/firebase';
import { cn } from '@/lib/utils';
import { observeAuthState, signIn, signOut } from '@/services/authService';
import { createLoginFromExtension } from '@/services/vaultService';
import type {
  DecryptedVaultItem,
  EncryptedBlob,
  LoginItemPayload
} from '@/types/vault';

const WEB_VAULT_URL = 'https://locxy.vercel.app';
const SESSION_KEY_STORAGE = 'locxy_session_vault_jwk';

type TabView = 'vault' | 'add' | 'generator';

interface ActiveSiteInfo {
  fullUrl: string;
  domain: string;
  title: string;
}

function extractDomain(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    const parts = host.split('.');
    return parts.length > 2 ? parts.slice(-2).join('.') : host;
  } catch {
    return '';
  }
}

function formatSiteName(domain: string, pageTitle: string): string {
  if (domain) {
    const base = domain.split('.')[0] ?? domain;
    return base.charAt(0).toUpperCase() + base.slice(1);
  }
  return pageTitle.split(/[-|—]/)[0]?.trim() || '';
}

async function saveVaultKeyToSessionRam(vaultKey: CryptoKey): Promise<void> {
  const jwk = await crypto.subtle.exportKey('jwk', vaultKey);
  await new Promise<void>((resolve) => {
    chrome.storage.session.set({ [SESSION_KEY_STORAGE]: jwk }, () => resolve());
  });
}

async function loadVaultKeyFromSessionRam(): Promise<CryptoKey | null> {
  const res = await new Promise<Record<string, any>>((resolve) => {
    chrome.storage.session.get([SESSION_KEY_STORAGE], (data) => resolve(data));
  });
  const jwk = res[SESSION_KEY_STORAGE] as JsonWebKey | undefined;
  if (!jwk) return null;
  try {
    return await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'AES-GCM', length: 256 },
      true,
      ['encrypt', 'decrypt']
    );
  } catch {
    return null;
  }
}

export function PopupApp() {
  const [authReady, setAuthReady] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string>('');
  const [vaultKey, setVaultKey] = useState<CryptoKey | null>(null);

  // Active tab detection
  const [activeSite, setActiveSite] = useState<ActiveSiteInfo>({
    fullUrl: '',
    domain: '',
    title: ''
  });

  // Unlock form state
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  // Vault state
  const [items, setItems] = useState<DecryptedVaultItem[]>([]);
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<TabView>('vault');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(
    null
  );

  // Add login state
  const [newName, setNewName] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingItem, setSavingItem] = useState(false);

  // Generator state
  const [genLength, setGenLength] = useState(18);
  const [genUpper, setGenUpper] = useState(true);
  const [genLower, setGenLower] = useState(true);
  const [genDigits, setGenDigits] = useState(true);
  const [genSymbols, setGenSymbols] = useState(true);
  const [generatedPw, setGeneratedPw] = useState(() =>
    generatePassword({
      length: 18,
      uppercase: true,
      lowercase: true,
      numbers: true,
      symbols: true,
      avoidAmbiguous: true
    })
  );

  const flashBanner = (kind: 'ok' | 'err', text: string) => {
    setBannerMsg({ kind, text });
    window.setTimeout(() => setBannerMsg(null), 3200);
  };

  // 1. Detect current browser tab URL on popup open
  useEffect(() => {
    chrome.tabs.query({ active: true, currentWindow: true }).then((tabs) => {
      const current = tabs[0];
      const fullUrl = current?.url ?? '';
      const domain = extractDomain(fullUrl);
      const title = current?.title ?? '';
      setActiveSite({ fullUrl: domain ? fullUrl : '', domain, title });
      setNewUrl(domain ? fullUrl : '');
      setNewName(formatSiteName(domain, title));
    });
  }, []);

  // 2. Restore Firebase auth + RAM session key
  useEffect(() => {
    const unsub = observeAuthState(async (user) => {
      if (!user) {
        setUserId(null);
        setUserEmail('');
        setVaultKey(null);
        setItems([]);
        setAuthReady(true);
        return;
      }

      setUserId(user.uid);
      setUserEmail(user.email ?? '');
      setEmailInput(user.email ?? '');

      const cachedKey = await loadVaultKeyFromSessionRam();
      if (cachedKey) {
        setVaultKey(cachedKey);
      }
      setAuthReady(true);
    });

    return unsub;
  }, []);

  // 3. Live Firestore subscription when unlocked
  useEffect(() => {
    if (!userId || !vaultKey) {
      setItems([]);
      return;
    }

    const itemsRef = collection(db, 'users', userId, 'items');

    const unsub = onSnapshot(
      itemsRef,
      async (snap) => {
        const decrypted: DecryptedVaultItem[] = [];
        for (const docSnap of snap.docs) {
          const d = docSnap.data() as Record<string, any>;
          if (d.deletedAt != null) continue;

          const blob: EncryptedBlob | undefined =
            typeof d.ciphertext === 'string' && typeof d.iv === 'string'
              ? { ciphertext: d.ciphertext, iv: d.iv }
              : ((d.encryptedData ?? d.blob) as EncryptedBlob | undefined);

          if (!blob?.ciphertext || !blob?.iv) continue;

          try {
            const payload = await cryptoEngine.decryptItem(vaultKey, blob);
            if (payload.type === 'login') {
              decrypted.push({
                id: docSnap.id,
                type: 'login',
                folderId: (d.folderId as string | null) ?? null,
                favorite: Boolean(d.favorite),
                ciphertext: blob.ciphertext,
                iv: blob.iv,
                payload,
                createdAt: Number(d.createdAt ?? Date.now()),
                updatedAt: Number(d.updatedAt ?? Date.now()),
                deletedAt: null
              });
            }
          } catch {
            /* skip unreadable item */
          }
        }
        decrypted.sort((a, b) => a.payload.name.localeCompare(b.payload.name));
        setItems(decrypted);
      },
      () => {
        flashBanner('err', 'Could not sync vault with Firestore.');
      }
    );

    return unsub;
  }, [userId, vaultKey]);

  const handleUnlockOrSignIn = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const targetEmail = emailInput.trim() || userEmail;
      const session = await signIn(targetEmail, passwordInput);
      // Re-unwrap as extractable to store in RAM-only chrome.storage.session
      const extractableKey = await cryptoEngine.unwrapVaultKeyExtractable(
        {
          ciphertext: session.profile.wrappedVaultKey,
          iv: session.profile.vaultKeyIv
        },
        session.masterKey
      );
      await saveVaultKeyToSessionRam(extractableKey);
      chrome.runtime.sendMessage({ action: 'resetAutoLock' });
      setVaultKey(extractableKey);
      setPasswordInput('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unlock failed');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLock = () => {
    chrome.storage.session.clear(() => {
      setVaultKey(null);
      setItems([]);
      setPasswordInput('');
    });
  };

  const handleSignOut = async () => {
    chrome.storage.session.clear();
    await signOut();
    setVaultKey(null);
    setUserId(null);
    setItems([]);
  };

  const copySecret = async (value: string, tag: string, isSensitive = false) => {
    if (!value) {
      flashBanner('err', 'Nothing to copy for this field.');
      return;
    }
    await navigator.clipboard.writeText(value);
    setCopiedId(tag);
    window.setTimeout(() => setCopiedId((prev) => (prev === tag ? null : prev)), 1800);

    if (isSensitive) {
      window.setTimeout(() => {
        navigator.clipboard.writeText('').catch(() => {});
      }, 30000);
    }
  };

  const handleAutofill = (login: LoginItemPayload['login']) => {
    chrome.runtime.sendMessage(
      {
        action: 'triggerAutofill',
        username: login.username,
        password: login.password
      },
      (res: { success?: boolean } | undefined) => {
        if (res?.success) {
          flashBanner('ok', 'Credentials filled into active page.');
        } else {
          void copySecret(login.password, 'fallback', true);
          flashBanner('ok', 'No form detected — password copied to clipboard.');
        }
      }
    );
  };

  const handleSaveNewLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (!userId || !vaultKey) return;
    if (!newPassword) {
      flashBanner('err', 'Password is required.');
      return;
    }

    setSavingItem(true);
    try {
      await createLoginFromExtension(userId, vaultKey, {
        name: newName,
        url: newUrl,
        username: newUsername,
        password: newPassword
      });
      setNewUsername('');
      setNewPassword('');
      setTab('vault');
      flashBanner('ok', 'Saved & synced to your Locxy vault.');
    } catch (err) {
      flashBanner('err', err instanceof Error ? err.message : 'Failed to save login');
    } finally {
      setSavingItem(false);
    }
  };

  const regenerate = () => {
    setGeneratedPw(
      generatePassword({
        length: genLength,
        uppercase: genUpper,
        lowercase: genLower,
        numbers: genDigits,
        symbols: genSymbols,
        avoidAmbiguous: true
      })
    );
  };

  // Partition vault items into Current Site Matches vs All Other Logins
  const { matchedItems, otherItems } = useMemo(() => {
    const q = search.trim().toLowerCase();
    const domainBase = activeSite.domain.split('.')[0] ?? '';
    const matched: DecryptedVaultItem[] = [];
    const others: DecryptedVaultItem[] = [];

    for (const item of items) {
      if (item.payload.type !== 'login') continue;
      const login = item.payload.login;
      const lowerName = item.payload.name.toLowerCase();
      const nameMatch = lowerName.includes(q);
      const userMatch = login.username.toLowerCase().includes(q);
      const uriMatch = login.uris.some((u) => u.uri.toLowerCase().includes(q));

      if (q && !nameMatch && !userMatch && !uriMatch) continue;

      const isCurrentSite =
        Boolean(activeSite.domain) &&
        (login.uris.some((u) => u.uri.toLowerCase().includes(activeSite.domain)) ||
          (domainBase.length >= 3 && lowerName.includes(domainBase)));

      if (isCurrentSite) matched.push(item);
      else others.push(item);
    }

    return { matchedItems: matched, otherItems: others };
  }, [items, search, activeSite.domain]);

  if (!authReady) {
    return (
      <div className="flex h-[520px] w-[370px] items-center justify-center bg-canvas text-muted">
        <span className="text-xs">Initializing Locxy...</span>
      </div>
    );
  }

  return (
    <div className="flex h-[520px] w-[370px] flex-col bg-canvas text-ink select-none">
      {/* Top Bar */}
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-line bg-surface px-3.5">
        <div className="flex items-center gap-2.5">
          <img
            src={logoSrc}
            alt="Locxy"
            className="h-7 w-7 rounded-lg object-cover shadow-glow"
          />
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-bold tracking-tight text-ink">Locxy</span>
              <span className="rounded bg-brand/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-brand">
                ZK
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {vaultKey && (
            <button
              type="button"
              onClick={handleLock}
              title="Lock vault"
              className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-elevated px-2 text-[11px] font-medium text-muted transition hover:text-ink"
            >
              <Lock className="h-3 w-3" />
              Lock
            </button>
          )}
          <button
            type="button"
            onClick={() => chrome.tabs.create({ url: WEB_VAULT_URL })}
            title="Open Locxy Web Vault"
            className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-elevated px-2 text-[11px] font-medium text-ink transition hover:border-brand/50"
          >
            Web <ExternalLink className="h-3 w-3 text-muted" />
          </button>
        </div>
      </header>

      {/* Toast Banner */}
      {bannerMsg && (
        <div
          className={cn(
            'flex items-center gap-2 border-b px-3.5 py-2 text-xs animate-fade-in',
            bannerMsg.kind === 'ok'
              ? 'border-success/30 bg-success/15 text-success'
              : 'border-danger/30 bg-danger/15 text-danger'
          )}
        >
          {bannerMsg.kind === 'ok' ? (
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          )}
          <span className="truncate">{bannerMsg.text}</span>
        </div>
      )}

      {/* LOCKED / SIGN-IN VIEW */}
      {!vaultKey ? (
        <main className="flex flex-1 flex-col justify-between p-4">
          <div className="my-auto space-y-4 animate-rise">
            <div className="text-center">
              <div className="mx-auto mb-2.5 flex h-11 w-11 items-center justify-center rounded-2xl border border-brand/30 bg-brand/15 text-brand">
                <Lock className="h-5 w-5" />
              </div>
              <h2 className="text-base font-semibold text-ink">
                {userId ? 'Unlock Locxy Vault' : 'Sign in to Locxy'}
              </h2>
              <p className="mt-1 text-xs text-muted">
                {userId
                  ? `Signed in as ${userEmail}`
                  : 'Keys are derived locally and held in RAM only.'}
              </p>
            </div>

            <form onSubmit={handleUnlockOrSignIn} className="space-y-3">
              {!userId && (
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-muted">
                    Email
                  </label>
                  <input
                    type="email"
                    required
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="you@example.com"
                    className="h-9 w-full rounded-lg border border-line bg-elevated px-3 text-xs text-ink focus:border-brand focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-[11px] font-medium text-muted">
                  Master password
                </label>
                <input
                  type="password"
                  required
                  autoFocus
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Enter your master password"
                  className="h-9 w-full rounded-lg border border-line bg-elevated px-3 text-xs text-ink focus:border-brand focus:outline-none"
                />
              </div>

              {authError && (
                <div className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger/10 px-2.5 py-2 text-[11px] text-danger">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{authError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="h-9 w-full rounded-lg bg-brand text-xs font-semibold text-brand-ink transition hover:opacity-90 disabled:opacity-50"
              >
                {authLoading ? 'Deriving Argon2id keys...' : 'Unlock Vault'}
              </button>
            </form>

            {userId && (
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full text-center text-[11px] text-muted transition hover:text-danger"
              >
                Switch account / Sign out
              </button>
            )}
          </div>

          {/* Generator Shortcut while locked */}
          <div className="rounded-xl border border-line bg-surface p-2.5">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                Quick Password Generator
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={regenerate}
                  className="rounded p-1 text-muted hover:bg-elevated hover:text-ink"
                  title="Regenerate"
                >
                  <Dices className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void copySecret(generatedPw, 'locked-gen', true)}
                  className="rounded bg-elevated px-2 py-0.5 text-[10px] font-medium text-ink hover:bg-raised"
                >
                  {copiedId === 'locked-gen' ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
            <div className="truncate rounded bg-elevated px-2.5 py-1.5 font-mono text-xs text-success">
              {generatedPw}
            </div>
          </div>
        </main>
      ) : (
        /* UNLOCKED COMPANION WORKSPACE */
        <>
          {/* Navigation Tabs */}
          <nav className="grid shrink-0 grid-cols-3 border-b border-line bg-surface p-1 text-xs">
            <button
              type="button"
              onClick={() => setTab('vault')}
              className={cn(
                'flex items-center justify-center gap-1.5 rounded-md py-1.5 font-medium transition',
                tab === 'vault'
                  ? 'bg-brand text-brand-ink shadow-sm'
                  : 'text-muted hover:text-ink'
              )}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Vault
            </button>
            <button
              type="button"
              onClick={() => {
                setNewUrl(activeSite.fullUrl);
                setNewName(formatSiteName(activeSite.domain, activeSite.title));
                setTab('add');
              }}
              className={cn(
                'flex items-center justify-center gap-1.5 rounded-md py-1.5 font-medium transition',
                tab === 'add'
                  ? 'bg-brand text-brand-ink shadow-sm'
                  : 'text-muted hover:text-ink'
              )}
            >
              <Plus className="h-3.5 w-3.5" />
              Add Login
            </button>
            <button
              type="button"
              onClick={() => setTab('generator')}
              className={cn(
                'flex items-center justify-center gap-1.5 rounded-md py-1.5 font-medium transition',
                tab === 'generator'
                  ? 'bg-brand text-brand-ink shadow-sm'
                  : 'text-muted hover:text-ink'
              )}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Generator
            </button>
          </nav>

          {/* TAB 1: VAULT (AUTO-MATCHED + ALL LOGINS, PASSWORDS ALWAYS MASKED) */}
          {tab === 'vault' && (
            <div className="flex min-h-0 flex-1 flex-col">
              {/* Active Site Indicator + Search */}
              <div className="shrink-0 space-y-2 border-b border-line bg-surface/60 p-3">
                <div className="flex items-center justify-between rounded-lg border border-line bg-elevated/80 px-2.5 py-1.5 text-[11px]">
                  <div className="flex min-w-0 items-center gap-1.5 text-muted">
                    <Globe className="h-3.5 w-3.5 shrink-0 text-brand" />
                    <span className="truncate">
                      {activeSite.domain ? (
                        <>
                          Active site:{' '}
                          <strong className="font-semibold text-ink">
                            {activeSite.domain}
                          </strong>
                        </>
                      ) : (
                        'Browser system tab'
                      )}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setNewUrl(activeSite.fullUrl);
                      setNewName(formatSiteName(activeSite.domain, activeSite.title));
                      setTab('add');
                    }}
                    className="shrink-0 font-medium text-brand hover:underline"
                  >
                    + Save site
                  </button>
                </div>

                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search all logins (e.g. Gmail, GitHub)..."
                    className="h-8 w-full rounded-lg border border-line bg-elevated pl-8 pr-3 text-xs text-ink placeholder:text-muted focus:border-brand focus:outline-none"
                  />
                </div>
              </div>

              {/* Scrollable Login List */}
              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 scrollbar-thin">
                {matchedItems.length > 0 && (
                  <div>
                    <div className="mb-1.5 flex items-center justify-between px-1">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-brand">
                        Matching {activeSite.domain} ({matchedItems.length})
                      </span>
                    </div>
                    <div className="space-y-2">
                      {matchedItems.map((item) => (
                        <VaultLoginCard
                          key={item.id}
                          item={item}
                          highlighted
                          copiedId={copiedId}
                          onCopy={copySecret}
                          onFill={handleAutofill}
                        />
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <div className="mb-1.5 flex items-center justify-between px-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                      {matchedItems.length > 0 ? 'All Other Logins' : 'Saved Logins'} (
                      {otherItems.length})
                    </span>
                  </div>

                  {otherItems.length === 0 && matchedItems.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-line p-6 text-center">
                      <p className="text-xs text-muted">No matching logins found.</p>
                      <button
                        type="button"
                        onClick={() => setTab('add')}
                        className="mt-2.5 inline-flex items-center gap-1 rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-brand-ink"
                      >
                        <Plus className="h-3.5 w-3.5" /> Add Login for{' '}
                        {activeSite.domain || 'Site'}
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {otherItems.map((item) => (
                        <VaultLoginCard
                          key={item.id}
                          item={item}
                          highlighted={false}
                          copiedId={copiedId}
                          onCopy={copySecret}
                          onFill={handleAutofill}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: ADD NEW LOGIN DIRECTLY TO VAULT */}
          {tab === 'add' && (
            <form
              onSubmit={handleSaveNewLogin}
              className="flex min-h-0 flex-1 flex-col justify-between overflow-y-auto p-3.5 scrollbar-thin"
            >
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-muted">
                    Website / App Name
                  </label>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Gmail"
                    className="h-9 w-full rounded-lg border border-line bg-elevated px-3 text-xs text-ink focus:border-brand focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-muted">
                    Website URL (Auto-detected)
                  </label>
                  <input
                    type="text"
                    value={newUrl}
                    onChange={(e) => setNewUrl(e.target.value)}
                    placeholder="https://accounts.google.com"
                    className="h-9 w-full rounded-lg border border-line bg-elevated px-3 font-mono text-xs text-ink focus:border-brand focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-muted">
                    Username or Email
                  </label>
                  <input
                    type="text"
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    placeholder="you@gmail.com"
                    className="h-9 w-full rounded-lg border border-line bg-elevated px-3 text-xs text-ink focus:border-brand focus:outline-none"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-[11px] font-medium text-muted">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const pw = generatePassword({
                          length: 18,
                          uppercase: true,
                          lowercase: true,
                          numbers: true,
                          symbols: true,
                          avoidAmbiguous: true
                        });
                        setNewPassword(pw);
                        void copySecret(pw, 'new-pw', true);
                        flashBanner('ok', 'Strong password generated & copied.');
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-brand hover:underline"
                    >
                      <Dices className="h-3 w-3" /> Auto-generate
                    </button>
                  </div>
                  <input
                    type="password"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="h-9 w-full rounded-lg border border-line bg-elevated px-3 font-mono text-xs text-ink focus:border-brand focus:outline-none"
                  />
                </div>
              </div>

              <div className="mt-4 flex gap-2 border-t border-line pt-3">
                <button
                  type="button"
                  onClick={() => setTab('vault')}
                  className="h-9 flex-1 rounded-lg border border-line bg-elevated text-xs font-medium text-ink hover:bg-raised"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingItem}
                  className="h-9 flex-1 rounded-lg bg-brand text-xs font-semibold text-brand-ink transition hover:opacity-90 disabled:opacity-50"
                >
                  {savingItem ? 'Encrypting...' : 'Save to Vault'}
                </button>
              </div>
            </form>
          )}

          {/* TAB 3: PASSWORD GENERATOR */}
          {tab === 'generator' && (
            <div className="flex min-h-0 flex-1 flex-col justify-between p-3.5">
              <div className="space-y-4">
                <div className="rounded-xl border border-line bg-surface p-3">
                  <div className="break-all font-mono text-sm font-medium text-success">
                    {generatedPw}
                  </div>
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={regenerate}
                      className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border border-line bg-elevated text-xs font-medium text-ink hover:bg-raised"
                    >
                      <Dices className="h-3.5 w-3.5" /> Regenerate
                    </button>
                    <button
                      type="button"
                      onClick={() => void copySecret(generatedPw, 'gen-tab', true)}
                      className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-brand text-xs font-semibold text-brand-ink"
                    >
                      {copiedId === 'gen-tab' ? (
                        <>
                          <Check className="h-3.5 w-3.5" /> Copied
                        </>
                      ) : (
                        'Copy Password'
                      )}
                    </button>
                  </div>
                </div>

                <div className="space-y-3 rounded-xl border border-line bg-surface p-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted">Length</span>
                    <span className="font-mono font-semibold text-ink">{genLength}</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={48}
                    value={genLength}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      setGenLength(val);
                      setGeneratedPw(
                        generatePassword({
                          length: val,
                          uppercase: genUpper,
                          lowercase: genLower,
                          numbers: genDigits,
                          symbols: genSymbols,
                          avoidAmbiguous: true
                        })
                      );
                    }}
                    className="w-full accent-[var(--lc-brand)]"
                  />

                  <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                    {(
                      [
                        ['Uppercase (A-Z)', genUpper, setGenUpper],
                        ['Lowercase (a-z)', genLower, setGenLower],
                        ['Numbers (0-9)', genDigits, setGenDigits],
                        ['Symbols (!@#$)', genSymbols, setGenSymbols]
                      ] as const
                    ).map(([label, checked, setter]) => (
                      <label
                        key={label}
                        className="flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-elevated px-2.5 py-1.5"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => setter(e.target.checked)}
                          className="accent-[var(--lc-brand)]"
                        />
                        <span className="text-[11px] text-ink">{label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              <p className="text-center text-[10px] text-muted">
                Generated locally via Web Crypto CSPRNG · Clipboard auto-clears in 30s
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/* Vault Item Card — Passwords remain strictly hidden (no reveal button) */
function VaultLoginCard({
  item,
  highlighted,
  copiedId,
  onCopy,
  onFill
}: {
  item: DecryptedVaultItem;
  highlighted: boolean;
  copiedId: string | null;
  onCopy: (value: string, tag: string, isSensitive?: boolean) => Promise<void>;
  onFill: (login: LoginItemPayload['login']) => void;
}) {
  if (item.payload.type !== 'login') return null;
  const login = item.payload.login;

  return (
    <div
      className={cn(
        'rounded-xl border bg-surface p-2.5 transition',
        highlighted
          ? 'border-brand/60 shadow-[inset_3px_0_0_var(--lc-brand)]'
          : 'border-line hover:border-line/80'
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="truncate text-xs font-semibold text-ink">
            {item.payload.name}
          </div>
          <div className="mt-0.5 truncate text-[11px] text-muted">
            {login.username || 'No username'}
          </div>
          <div className="mt-1 font-mono text-[10px] tracking-widest text-muted/70">
            ••••••••••••
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => void onCopy(login.username, `${item.id}-u`, false)}
            title="Copy username"
            className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-elevated px-2 text-[10px] font-medium text-ink transition hover:border-brand/50"
          >
            {copiedId === `${item.id}-u` ? (
              <Check className="h-3 w-3 text-success" />
            ) : (
              <User className="h-3 w-3 text-muted" />
            )}
            User
          </button>

          <button
            type="button"
            onClick={() => void onCopy(login.password, `${item.id}-p`, true)}
            title="Copy hidden password"
            className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-elevated px-2 text-[10px] font-medium text-ink transition hover:border-brand/50"
          >
            {copiedId === `${item.id}-p` ? (
              <Check className="h-3 w-3 text-success" />
            ) : (
              <KeyRound className="h-3 w-3 text-brand" />
            )}
            Pass
          </button>

          <button
            type="button"
            onClick={() => onFill(login)}
            title="Autofill on active page"
            className="inline-flex h-7 items-center gap-1 rounded-md bg-brand px-2 text-[10px] font-semibold text-brand-ink transition hover:opacity-90"
          >
            <Wand2 className="h-3 w-3" />
            Fill
          </button>
        </div>
      </div>
    </div>
  );
}