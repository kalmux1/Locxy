import {
  AlertCircle,
  Check,
  Copy,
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
  Wand2,
  X
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';

import logoSrc from '@/assets/locxy-logo.png';
import { cryptoEngine } from '@/crypto/engine';
import { generatePassword } from '@/crypto/generator';
import { db } from '@/lib/firebase';
import { cn } from '@/lib/utils';
import { observeAuthState, signIn, signOut, unlock } from '@/services/authService';
import { createLoginFromExtension } from '@/services/vaultService';
import type {
  DecryptedVaultItem,
  EncryptedBlob,
  LoginItemPayload
} from '@/types/vault';

const WEB_VAULT_URL = 'https://locxy.vercel.app';
const SESSION_KEY_STORAGE = 'locxy_session_vault_jwk';

type TabView = 'vault' | 'add' | 'generator';

const NAV_TABS: Array<{ id: TabView; label: string; icon: typeof ShieldCheck }> = [
  { id: 'vault', label: 'Vault', icon: ShieldCheck },
  { id: 'add', label: 'Add Login', icon: Plus },
  { id: 'generator', label: 'Generate', icon: Sparkles }
];

const MULTI_PART_TLDS = new Set([
  'co.uk',
  'org.uk',
  'ac.uk',
  'gov.uk',
  'me.uk',
  'com.au',
  'net.au',
  'org.au',
  'edu.au',
  'co.in',
  'net.in',
  'org.in',
  'ac.in',
  'gov.in',
  'co.jp',
  'ne.jp',
  'or.jp',
  'co.nz',
  'org.nz',
  'com.br',
  'co.za',
  'com.sg',
  'com.hk',
  'co.kr',
  'com.mx',
  'com.tr'
]);

interface ActiveSiteInfo {
  fullUrl: string;
  host: string;
  domain: string;
  title: string;
}

function getRegistrableDomain(hostname: string): string {
  const host = hostname.replace(/^www\./i, '').toLowerCase();
  const parts = host.split('.').filter(Boolean);
  if (parts.length <= 2) return host;
  const lastTwo = parts.slice(-2).join('.');
  if (MULTI_PART_TLDS.has(lastTwo) && parts.length >= 3) {
    return parts.slice(-3).join('.');
  }
  return lastTwo;
}

function extractSiteFromUrl(rawUrl: string): { host: string; domain: string } {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { host: '', domain: '' };
    }
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    return { host, domain: getRegistrableDomain(host) };
  } catch {
    return { host: '', domain: '' };
  }
}

function isUriMatchingSite(rawUri: string, activeDomain: string): boolean {
  if (!activeDomain) return false;
  const trimmed = rawUri.trim();
  if (!trimmed) return false;
  try {
    const withProto = /^[a-z]+:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(withProto);
    const itemHost = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    const itemDomain = getRegistrableDomain(itemHost);
    return itemDomain === activeDomain;
  } catch {
    return false;
  }
}

function formatSiteName(domain: string, pageTitle: string): string {
  if (domain) {
    const base = domain.split('.')[0] ?? domain;
    return base.charAt(0).toUpperCase() + base.slice(1);
  }
  return pageTitle.split(/[-|—]/)[0]?.trim() || '';
}

function parseRecoveryCodesInput(raw: string): string[] {
  return raw
    .split(/[\s,;]+/)
    .map((c) => c.trim())
    .filter(Boolean);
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
    host: '',
    domain: '',
    title: ''
  });

  // Unlock form state
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  // Reprompt modal state inside popup
  const [repromptAction, setRepromptAction] = useState<{
    itemId: string;
    label: string;
    run: () => void | Promise<void>;
  } | null>(null);
  const [repromptPw, setRepromptPw] = useState('');
  const [repromptBusy, setRepromptBusy] = useState(false);
  const [repromptErr, setRepromptErr] = useState<string | null>(null);
  const [verifiedIds, setVerifiedIds] = useState<Set<string>>(() => new Set());

  // Vault state
  const [items, setItems] = useState<DecryptedVaultItem[]>([]);
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<TabView>('vault');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [diceSpinKey, setDiceSpinKey] = useState(0);
  const [bannerMsg, setBannerMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(
    null
  );

  // Add login state
  const [newName, setNewName] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRecoveryCodes, setNewRecoveryCodes] = useState('');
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

  const lastActivityPingRef = useRef(0);
  const touchAutoLock = useCallback(() => {
    const now = Date.now();
    if (now - lastActivityPingRef.current < 15_000) return;
    lastActivityPingRef.current = now;
    chrome.runtime.sendMessage({ action: 'resetAutoLock' });
  }, []);

  const flashBanner = (kind: 'ok' | 'err', text: string) => {
    setBannerMsg({ kind, text });
    window.setTimeout(() => setBannerMsg(null), 3000);
  };

  // 1. Detect current browser tab URL on popup open
  useEffect(() => {
    chrome.tabs.query({ active: true, currentWindow: true }).then((tabs) => {
      const current = tabs[0];
      const fullUrl = current?.url ?? '';
      const { host, domain } = extractSiteFromUrl(fullUrl);
      const title = current?.title ?? '';
      setActiveSite({ fullUrl: domain ? fullUrl : '', host, domain, title });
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
        touchAutoLock();
      }
      setAuthReady(true);
    });

    return unsub;
  }, [touchAutoLock]);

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
      const session = await signIn(targetEmail, passwordInput, false);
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
    chrome.runtime.sendMessage({ action: 'clearAutoLock' });
    chrome.storage.session.clear(() => {
      setVaultKey(null);
      setItems([]);
      setPasswordInput('');
      setVerifiedIds(new Set());
    });
  };

  const handleSignOut = async () => {
    chrome.runtime.sendMessage({ action: 'clearAutoLock' });
    chrome.storage.session.clear();
    await signOut();
    setVaultKey(null);
    setUserId(null);
    setItems([]);
    setVerifiedIds(new Set());
  };

  const runProtected = (
    item: DecryptedVaultItem,
    label: string,
    fn: () => void | Promise<void>
  ) => {
    touchAutoLock();
    if (item.payload.reprompt !== 1 || verifiedIds.has(item.id)) {
      void fn();
      return;
    }
    setRepromptPw('');
    setRepromptErr(null);
    setRepromptAction({ itemId: item.id, label, run: fn });
  };

  const handleVerifyReprompt = async (e: FormEvent) => {
    e.preventDefault();
    if (!repromptAction) return;
    setRepromptBusy(true);
    setRepromptErr(null);
    try {
      await unlock(repromptPw);
      setVerifiedIds((prev) => new Set(prev).add(repromptAction.itemId));
      const pendingRun = repromptAction.run;
      setRepromptAction(null);
      setRepromptPw('');
      await pendingRun();
    } catch (err) {
      setRepromptErr(err instanceof Error ? err.message : 'Incorrect master password');
    } finally {
      setRepromptBusy(false);
    }
  };

  const copySecret = async (value: string, tag: string, isSensitive = false) => {
    touchAutoLock();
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
    touchAutoLock();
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
          flashBanner('ok', 'No form found — password copied to clipboard.');
        }
      }
    );
  };

  const handleSaveNewLogin = async (e: FormEvent) => {
    e.preventDefault();
    touchAutoLock();
    if (!userId || !vaultKey) return;
    if (!newPassword) {
      flashBanner('err', 'Password is required.');
      return;
    }

    setSavingItem(true);
    try {
      const parsedCodes = parseRecoveryCodesInput(newRecoveryCodes);
      await createLoginFromExtension(userId, vaultKey, {
        name: newName,
        url: newUrl,
        username: newUsername,
        password: newPassword,
        recoveryCodes: parsedCodes
      });
      setNewUsername('');
      setNewPassword('');
      setNewRecoveryCodes('');
      setTab('vault');
      flashBanner('ok', 'Encrypted & saved to your Locxy vault.');
    } catch (err) {
      flashBanner('err', err instanceof Error ? err.message : 'Failed to save login');
    } finally {
      setSavingItem(false);
    }
  };

  const regenerate = (len = genLength) => {
    touchAutoLock();
    setDiceSpinKey((k) => k + 1);
    setGeneratedPw(
      generatePassword({
        length: len,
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
        login.uris.some((u) => isUriMatchingSite(u.uri, activeSite.domain));

      if (isCurrentSite) matched.push(item);
      else others.push(item);
    }

    return { matchedItems: matched, otherItems: others };
  }, [items, search, activeSite.domain]);

  const parsedNewCodeCount = useMemo(
    () => parseRecoveryCodesInput(newRecoveryCodes).length,
    [newRecoveryCodes]
  );

  const activeTabIndex = NAV_TABS.findIndex((t) => t.id === tab);

  if (!authReady) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-canvas bg-vault-grid text-muted">
        <img
          src={logoSrc}
          alt="Locxy"
          className="h-11 w-11 animate-pulse rounded-2xl object-cover"
        />
        <span className="text-xs font-medium tracking-wide">Unlocking workspace...</span>
      </div>
    );
  }

  return (
    <div
      onPointerDown={() => {
        if (vaultKey) touchAutoLock();
      }}
      className="relative flex h-full w-full flex-col overflow-hidden bg-canvas bg-vault-grid text-ink select-none"
    >
      {/* Top Header */}
      <header className="relative z-10 flex h-12 shrink-0 items-center justify-between border-b border-line/80 bg-surface/85 px-3.5 backdrop-blur-md">
        <div className="flex items-center gap-2.5">
          <div className="relative">
            <img
              src={logoSrc}
              alt="Locxy"
              className="h-7 w-7 rounded-lg object-cover ring-1 ring-brand/40"
            />
            {vaultKey && (
              <span
                title="Vault unlocked in RAM"
                className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-surface bg-success"
              />
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-bold tracking-tight text-ink">Locxy</span>
            <span className="rounded-md border border-brand/30 bg-brand/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold tracking-wider text-brand">
              ZK
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {vaultKey && (
            <button
              type="button"
              onClick={handleLock}
              title="Lock vault immediately"
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-line bg-elevated/90 px-2.5 text-[11px] font-medium text-muted transition-all duration-150 hover:border-brand/40 hover:text-ink active:scale-95"
            >
              <Lock className="h-3 w-3" />
              <span>Lock</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => chrome.tabs.create({ url: WEB_VAULT_URL })}
            title="Open Locxy Web Vault"
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-line bg-elevated/90 px-2.5 text-[11px] font-medium text-ink transition-all duration-150 hover:border-brand/50 hover:bg-raised active:scale-95"
          >
            <span>Web</span>
            <ExternalLink className="h-3 w-3 text-brand" />
          </button>
        </div>
      </header>

      {/* Notification Banner */}
      {bannerMsg && (
        <div
          className={cn(
            'relative z-20 flex shrink-0 items-center gap-2 border-b px-3.5 py-2 text-[11px] font-medium backdrop-blur-md ext-tab-panel',
            bannerMsg.kind === 'ok'
              ? 'border-success/30 bg-success/15 text-success'
              : 'border-danger/30 bg-danger/15 text-danger'
          )}
        >
          {bannerMsg.kind === 'ok' ? (
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 ext-pop-icon" />
          ) : (
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          )}
          <span className="truncate">{bannerMsg.text}</span>
        </div>
      )}

      {/* Master Password Re-Prompt Overlay */}
      {repromptAction && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleVerifyReprompt}
            className="w-full max-w-xs space-y-3 rounded-2xl border border-line bg-surface p-4 shadow-2xl ext-card-enter"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-ink">
              <Lock className="h-4 w-4 text-brand" />
              <span>Verify master password</span>
            </div>
            <p className="text-[11px] leading-relaxed text-muted">
              Re-enter your master password to <strong className="text-ink">{repromptAction.label}</strong>.
            </p>
            <input
              type="password"
              required
              autoFocus
              value={repromptPw}
              onChange={(e) => setRepromptPw(e.target.value)}
              placeholder="Master password"
              className="h-9 w-full rounded-xl border border-line bg-elevated px-3 text-xs text-ink focus:border-brand focus:outline-none"
            />
            {repromptErr && <p className="text-[11px] text-danger">{repromptErr}</p>}
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setRepromptAction(null)}
                disabled={repromptBusy}
                className="h-8 flex-1 rounded-xl border border-line bg-elevated text-xs font-medium text-ink"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={repromptBusy || !repromptPw}
                className="h-8 flex-1 rounded-xl bg-brand text-xs font-semibold text-brand-ink disabled:opacity-50"
              >
                {repromptBusy ? 'Checking…' : 'Verify'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* LOCKED / SIGN-IN VIEW */}
      {!vaultKey ? (
        <main className="relative z-10 flex min-h-0 flex-1 flex-col justify-between p-4">
          <div className="my-auto space-y-4 ext-tab-panel">
            <div className="text-center">
              <div className="mx-auto mb-2.5 flex h-12 w-12 items-center justify-center rounded-2xl border border-brand/35 bg-linear-to-br from-brand/25 to-aqua-500/10 text-brand shadow-glow backdrop-blur-xs">
                <Lock className="h-5 w-5" />
              </div>
              <h2 className="text-base font-semibold tracking-tight text-ink">
                {userId ? 'Unlock Locxy Vault' : 'Sign in to Locxy'}
              </h2>
              <p className="mt-1 text-xs text-muted">
                {userId
                  ? `Signed in as ${userEmail}`
                  : 'Derived locally with Argon2id · Stored in RAM only'}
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
                    className="h-9 w-full rounded-xl border border-line bg-elevated/90 px-3 text-xs text-ink transition focus:border-brand focus:ring-2 focus:ring-brand/20 focus:outline-none"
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
                  className="h-9 w-full rounded-xl border border-line bg-elevated/90 px-3 text-xs text-ink transition focus:border-brand focus:ring-2 focus:ring-brand/20 focus:outline-none"
                />
              </div>

              {authError && (
                <div className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-[11px] text-danger ext-tab-panel">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{authError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="h-9.5 w-full rounded-xl bg-brand text-xs font-semibold text-brand-ink shadow-glow transition-all duration-150 hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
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

          {/* Quick Generator Card while locked */}
          <div className="rounded-xl border border-line/90 bg-surface/85 p-3 backdrop-blur-sm">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                Quick Password Generator
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => regenerate()}
                  className="rounded-md p-1 text-muted transition hover:bg-elevated hover:text-ink active:scale-90"
                  title="Regenerate"
                >
                  <Dices key={diceSpinKey} className="h-3.5 w-3.5 ext-spin-once" />
                </button>
                <button
                  type="button"
                  onClick={() => void copySecret(generatedPw, 'locked-gen', true)}
                  className="rounded-md border border-line bg-elevated px-2 py-0.5 text-[10px] font-medium text-ink transition hover:border-brand/50 active:scale-95"
                >
                  {copiedId === 'locked-gen' ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
            <div className="truncate rounded-lg border border-line/60 bg-elevated/80 px-2.5 py-1.5 font-mono text-xs text-success">
              {generatedPw}
            </div>
          </div>
        </main>
      ) : (
        /* UNLOCKED COMPANION WORKSPACE */
        <>
          {/* Animated Segmented Pill Navigation Bar */}
          <div className="relative z-10 shrink-0 border-b border-line/70 bg-surface/65 px-3 py-2 backdrop-blur-sm">
            <nav className="relative grid grid-cols-3 rounded-xl border border-line/80 bg-elevated/90 p-1">
              <span
                aria-hidden
                style={{
                  left: '4px',
                  width: 'calc((100% - 8px) / 3)',
                  transform: `translateX(${activeTabIndex * 100}%)`
                }}
                className="pointer-events-none absolute inset-y-1 rounded-lg bg-brand shadow-glow transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
              />

              {NAV_TABS.map(({ id, label, icon: Icon }) => {
                const isActive = tab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      touchAutoLock();
                      if (id === 'add') {
                        setNewUrl(activeSite.fullUrl);
                        setNewName(formatSiteName(activeSite.domain, activeSite.title));
                      }
                      setTab(id);
                    }}
                    className={cn(
                      'relative z-10 flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors duration-200',
                      isActive ? 'text-brand-ink' : 'text-muted hover:text-ink'
                    )}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* TAB 1: VAULT */}
          {tab === 'vault' && (
            <div key="tab-vault" className="flex min-h-0 flex-1 flex-col ext-tab-panel">
              <div className="shrink-0 space-y-2 border-b border-line/60 bg-surface/40 px-3 py-2.5 backdrop-blur-xs">
                <div className="flex items-center justify-between gap-2 rounded-xl border border-line/90 bg-elevated/80 px-2.5 py-1.5 text-[11px]">
                  <div className="flex min-w-0 items-center gap-1.5 text-muted">
                    <span className="relative flex h-2 w-2 shrink-0">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand opacity-60" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-brand" />
                    </span>
                    <Globe className="h-3.5 w-3.5 shrink-0 text-brand" />
                    <span className="truncate">
                      {activeSite.domain ? (
                        <>
                          Site:{' '}
                          <strong className="font-semibold text-ink">
                            {activeSite.domain}
                          </strong>
                        </>
                      ) : (
                        'System tab'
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
                    className="shrink-0 rounded-md bg-brand/15 px-2 py-0.5 text-[10px] font-semibold text-brand transition hover:bg-brand/25 active:scale-95"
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
                    placeholder="Search logins (e.g. Gmail, GitHub)..."
                    className="h-8.5 w-full rounded-xl border border-line/90 bg-elevated/85 pl-8 pr-7 text-xs text-ink placeholder:text-muted transition focus:border-brand focus:ring-2 focus:ring-brand/20 focus:outline-none"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      aria-label="Clear search"
                      className="absolute right-2 top-2 rounded p-0.5 text-muted hover:text-ink"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-2.5 ext-scroll">
                {matchedItems.length > 0 && (
                  <div>
                    <div className="mb-1.5 flex items-center justify-between px-1">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-brand">
                        Matching {activeSite.domain} ({matchedItems.length})
                      </span>
                    </div>
                    <div className="space-y-2">
                      {matchedItems.map((item, idx) => (
                        <VaultLoginCard
                          key={item.id}
                          item={item}
                          index={idx}
                          highlighted
                          copiedId={copiedId}
                          onCopy={copySecret}
                          onProtectedAction={runProtected}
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
                    <div className="rounded-2xl border border-dashed border-line bg-surface/65 p-6 text-center backdrop-blur-xs ext-card-enter">
                      <p className="text-xs text-muted">No matching logins found.</p>
                      <button
                        type="button"
                        onClick={() => setTab('add')}
                        className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-brand px-3.5 py-2 text-xs font-semibold text-brand-ink shadow-glow transition hover:brightness-110 active:scale-95"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add Login for {activeSite.domain || 'Site'}
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {otherItems.map((item, idx) => (
                        <VaultLoginCard
                          key={item.id}
                          item={item}
                          index={idx + matchedItems.length}
                          highlighted={false}
                          copiedId={copiedId}
                          onCopy={copySecret}
                          onProtectedAction={runProtected}
                          onFill={handleAutofill}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: ADD LOGIN */}
          {tab === 'add' && (
            <form
              key="tab-add"
              onSubmit={handleSaveNewLogin}
              className="flex min-h-0 flex-1 flex-col justify-between overflow-y-auto px-3.5 py-2.5 ext-scroll ext-tab-panel"
            >
              <div className="space-y-2.5">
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
                    className="h-8.5 w-full rounded-xl border border-line bg-elevated/85 px-3 text-xs text-ink transition focus:border-brand focus:ring-2 focus:ring-brand/20 focus:outline-none"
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
                    className="h-8.5 w-full rounded-xl border border-line bg-elevated/85 px-3 font-mono text-xs text-ink transition focus:border-brand focus:ring-2 focus:ring-brand/20 focus:outline-none"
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
                    className="h-8.5 w-full rounded-xl border border-line bg-elevated/85 px-3 text-xs text-ink transition focus:border-brand focus:ring-2 focus:ring-brand/20 focus:outline-none"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-[11px] font-medium text-muted">Password</label>
                    <button
                      type="button"
                      onClick={() => {
                        setDiceSpinKey((k) => k + 1);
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
                      className="inline-flex items-center gap-1 rounded-md bg-brand/15 px-2 py-0.5 text-[10px] font-semibold text-brand transition hover:bg-brand/25 active:scale-95"
                    >
                      <Dices key={diceSpinKey} className="h-3 w-3 ext-spin-once" />
                      Auto-generate
                    </button>
                  </div>
                  <input
                    type="password"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="h-8.5 w-full rounded-xl border border-line bg-elevated/85 px-3 font-mono text-xs text-ink transition focus:border-brand focus:ring-2 focus:ring-brand/20 focus:outline-none"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-[11px] font-medium text-muted">
                      2FA Recovery Codes (Optional)
                    </label>
                    {parsedNewCodeCount > 0 && (
                      <span className="rounded-md bg-brand/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-brand">
                        {parsedNewCodeCount} {parsedNewCodeCount === 1 ? 'code' : 'codes'}
                      </span>
                    )}
                  </div>
                  <textarea
                    rows={2}
                    value={newRecoveryCodes}
                    onChange={(e) => setNewRecoveryCodes(e.target.value)}
                    placeholder="Paste backup codes separated by space, comma, or new line..."
                    className="w-full resize-none rounded-xl border border-line bg-elevated/85 px-3 py-2 font-mono text-[11px] text-ink placeholder:text-muted/60 transition focus:border-brand focus:ring-2 focus:ring-brand/20 focus:outline-none"
                  />
                </div>
              </div>

              <div className="mt-2.5 flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setTab('vault')}
                  className="h-9 flex-1 rounded-xl border border-line bg-elevated/90 text-xs font-medium text-ink transition hover:bg-raised active:scale-95"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingItem}
                  className="h-9 flex-1 rounded-xl bg-brand text-xs font-semibold text-brand-ink shadow-glow transition hover:brightness-110 active:scale-95 disabled:opacity-50"
                >
                  {savingItem ? 'Encrypting...' : 'Save to Vault'}
                </button>
              </div>
            </form>
          )}

          {/* TAB 3: GENERATE */}
          {tab === 'generator' && (
            <div
              key="tab-generator"
              className="flex min-h-0 flex-1 flex-col justify-between px-3.5 py-3 ext-tab-panel"
            >
              <div className="space-y-3">
                <div className="rounded-2xl border border-line bg-surface/85 p-3 shadow-sm backdrop-blur-xs">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="inline-flex items-center gap-1 rounded-md bg-success/15 px-2 py-0.5 text-[10px] font-semibold text-success">
                      <ShieldCheck className="h-3 w-3" />
                      {genLength >= 16 ? 'Strong · CSPRNG' : 'Good · CSPRNG'}
                    </span>
                    <span className="font-mono text-[10px] text-muted">
                      {genLength} chars
                    </span>
                  </div>

                  <div className="rounded-xl border border-line/70 bg-elevated/90 px-3 py-2.5 font-mono text-[13px] font-medium break-all text-success">
                    {generatedPw}
                  </div>

                  <div className="mt-2.5 flex gap-2">
                    <button
                      type="button"
                      onClick={() => regenerate()}
                      className="inline-flex h-8.5 flex-1 items-center justify-center gap-1.5 rounded-xl border border-line bg-elevated text-xs font-medium text-ink transition hover:border-brand/40 hover:bg-raised active:scale-95"
                    >
                      <Dices
                        key={diceSpinKey}
                        className="h-3.5 w-3.5 text-brand ext-spin-once"
                      />
                      Regenerate
                    </button>
                    <button
                      type="button"
                      onClick={() => void copySecret(generatedPw, 'gen-tab', true)}
                      className="inline-flex h-8.5 flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand text-xs font-semibold text-brand-ink shadow-glow transition hover:brightness-110 active:scale-95"
                    >
                      {copiedId === 'gen-tab' ? (
                        <>
                          <Check className="h-3.5 w-3.5 ext-pop-icon" />
                          Copied
                        </>
                      ) : (
                        'Copy Password'
                      )}
                    </button>
                  </div>
                </div>

                <div className="space-y-3 rounded-2xl border border-line bg-surface/85 p-3 backdrop-blur-xs">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-muted">Password Length</span>
                    <span className="rounded-md bg-elevated px-2 py-0.5 font-mono text-xs font-semibold text-brand">
                      {genLength}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={48}
                    value={genLength}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      setGenLength(val);
                      regenerate(val);
                    }}
                    className="w-full cursor-pointer accent-brand"
                  />

                  <div className="grid grid-cols-2 gap-2 pt-0.5">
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
                        className={cn(
                          'flex cursor-pointer items-center gap-2 rounded-xl border px-2.5 py-2 text-[11px] font-medium transition-all duration-150 active:scale-95',
                          checked
                            ? 'border-brand/45 bg-brand/15 text-ink'
                            : 'border-line bg-elevated/75 text-muted hover:text-ink'
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => setter(e.target.checked)}
                          className="accent-brand"
                        />
                        <span className="truncate">{label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Anchored Bottom Status Bar */}
      <footer className="relative z-10 flex h-7.5 shrink-0 items-center justify-between border-t border-line/70 bg-surface/85 px-4 text-[10px] text-muted backdrop-blur-md">
        <span className="flex items-center gap-1">
          <ShieldCheck className="h-3 w-3 text-success" />
          AES-256-GCM · Zero-Knowledge
        </span>
        <span>
          By{' '}
          <a
            href="https://kalmux1.github.io/Kalmux-Portfolio/"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-brand hover:underline"
          >
            Kalmux
          </a>
        </span>
      </footer>
    </div>
  );
}

/* Vault Item Card */
function VaultLoginCard({
  item,
  index,
  highlighted,
  copiedId,
  onCopy,
  onProtectedAction,
  onFill
}: {
  item: DecryptedVaultItem;
  index: number;
  highlighted: boolean;
  copiedId: string | null;
  onCopy: (value: string, tag: string, isSensitive?: boolean) => Promise<void>;
  onProtectedAction: (
    item: DecryptedVaultItem,
    label: string,
    fn: () => void | Promise<void>
  ) => void;
  onFill: (login: LoginItemPayload['login']) => void;
}) {
  if (item.payload.type !== 'login') return null;
  const login = item.payload.login;
  const initial = (item.payload.name.trim()[0] ?? '?').toUpperCase();
  const recoveryCodes = (login.recoveryCodes ?? []).filter((c) => c.trim().length > 0);

  return (
    <div
      style={{ animationDelay: `${Math.min(index * 45, 270)}ms` }}
      className={cn(
        'group rounded-2xl border bg-surface/80 p-2.5 backdrop-blur-xs transition-all duration-200 hover:-translate-y-0.5 hover:bg-elevated/90 ext-card-enter',
        highlighted
          ? 'border-brand/60 shadow-[inset_3px_0_0_var(--lc-brand)]'
          : 'border-line/90 hover:border-brand/35'
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <div
            className={cn(
              'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border text-xs font-bold',
              highlighted
                ? 'border-brand/40 bg-linear-to-br from-brand/30 to-aqua-500/15 text-brand'
                : 'border-line bg-elevated text-ink'
            )}
          >
            {initial}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1">
              <span className="truncate text-xs font-semibold text-ink">
                {item.payload.name}
              </span>
              {item.payload.reprompt === 1 && (
                <Lock className="h-2.5 w-2.5 shrink-0 text-brand" />
              )}
            </div>
            <div className="truncate text-[11px] text-muted">
              {login.username || 'No username'}
            </div>
            <div className="mt-0.5 font-mono text-[10px] tracking-[0.2em] text-muted/65">
              ••••••••••
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => void onCopy(login.username, `${item.id}-u`, false)}
            title="Copy username"
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-line bg-elevated px-2 text-[10px] font-medium text-ink transition-all duration-150 hover:border-brand/50 hover:bg-raised active:scale-90"
          >
            {copiedId === `${item.id}-u` ? (
              <Check className="h-3 w-3 text-success ext-pop-icon" />
            ) : (
              <User className="h-3 w-3 text-muted" />
            )}
            <span>User</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onProtectedAction(item, 'copy this password', () =>
                onCopy(login.password, `${item.id}-p`, true)
              )
            }
            title="Copy hidden password"
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-line bg-elevated px-2 text-[10px] font-medium text-ink transition-all duration-150 hover:border-brand/50 hover:bg-raised active:scale-90"
          >
            {copiedId === `${item.id}-p` ? (
              <Check className="h-3 w-3 text-success ext-pop-icon" />
            ) : (
              <KeyRound className="h-3 w-3 text-brand" />
            )}
            <span>Pass</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onProtectedAction(item, 'autofill this login', () => onFill(login))
            }
            title="Autofill on active page"
            className="inline-flex h-7 items-center gap-1 rounded-lg bg-brand px-2.5 text-[10px] font-semibold text-brand-ink shadow-sm transition-all duration-150 hover:brightness-110 active:scale-90"
          >
            <Wand2 className="h-3 w-3" />
            <span>Fill</span>
          </button>
        </div>
      </div>

      {recoveryCodes.length > 0 && (
        <div className="mt-2 flex items-center justify-between border-t border-line/60 pt-1.5 text-[10px]">
          <span className="font-medium text-muted">
            2FA Recovery Codes ({recoveryCodes.length})
          </span>
          <button
            type="button"
            onClick={() =>
              onProtectedAction(item, 'copy recovery codes', () =>
                onCopy(recoveryCodes.join('\n'), `${item.id}-rc`, true)
              )
            }
            title="Copy all recovery codes (auto-clears in 30s)"
            className="inline-flex items-center gap-1 rounded-md border border-line bg-elevated/90 px-2 py-0.5 font-medium text-ink transition hover:border-brand/50 hover:bg-raised active:scale-95"
          >
            {copiedId === `${item.id}-rc` ? (
              <>
                <Check className="h-3 w-3 text-success ext-pop-icon" />
                <span className="text-success">Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3 w-3 text-brand" />
                <span>Copy codes</span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}