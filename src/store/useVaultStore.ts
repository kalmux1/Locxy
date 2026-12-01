/**
 * Locxy — RAM-only vault store.
 *
 * Persistence rules enforced here:
 *   - Zustand's `persist` middleware is configured with a `partialize`
 *     that saves ONLY `theme` and `autoLockMinutes` to localStorage.
 *   - MasterKey, VaultKey, AuthHash, profile, items and folders are
 *     NEVER persisted. They are cleared by `lock()` / `signOut()`.
 *
 * Auto-lock:
 *   - A module-level interval (5 s tick) checks `Date.now() - lastActivity`
 *     against `autoLockMinutes`.
 *   - Activity is tracked by module-level passive listeners for
 *     mousedown / keydown / touchstart / scroll / pointerdown, throttled
 *     to at most one `touch()` call every 500 ms.
 *   - `beforeunload` / `pagehide` call `lock()` as a defensive measure.
 *     The browser will reclaim RAM regardless, but this makes the intent
 *     explicit and gives subscribers a chance to react.
 */

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { User } from 'firebase/auth';

import type {
  AuthStatus,
  AutoLockMinutes,
  DecryptedFolder,
  DecryptedVaultItem,
  SortMode,
  ThemeMode,
  UserProfileRecord,
  VaultFilter
} from '@/types/vault';

/* ================================================================== *
 *  State shape
 * ================================================================== */

interface VaultState {
  // -------- Auth --------
  user: User | null;
  status: AuthStatus;
  authHash: string | null;

  // -------- Crypto keys (RAM only, non-extractable) --------
  masterKey: CryptoKey | null;
  vaultKey: CryptoKey | null;

  // -------- Profile & decrypted data (RAM only) --------
  profile: UserProfileRecord | null;
  items: DecryptedVaultItem[];
  folders: DecryptedFolder[];

  // -------- Loading flags --------
  loadingItems: boolean;
  loadingFolders: boolean;

  // -------- UI (persisted subset: theme, autoLockMinutes) --------
  theme: ThemeMode;
  autoLockMinutes: AutoLockMinutes;
  filter: VaultFilter;
  searchQuery: string;
  sort: SortMode;
  selectedItemId: string | null;

  // -------- Activity clock (RAM only) --------
  lastActivity: number;

  // -------- Actions --------
  setUser: (user: User | null) => void;
  setSession: (session: {
    user: User;
    masterKey: CryptoKey;
    vaultKey: CryptoKey;
    authHash: string;
    profile: UserProfileRecord;
  }) => void;
  setItems: (items: DecryptedVaultItem[]) => void;
  setFolders: (folders: DecryptedFolder[]) => void;
  setLoadingItems: (loading: boolean) => void;
  setLoadingFolders: (loading: boolean) => void;

  lock: () => void;
  signOutLocal: () => void;

  touch: () => void;
  setAutoLockMinutes: (minutes: AutoLockMinutes) => void;
  setTheme: (theme: ThemeMode) => void;

  setFilter: (filter: VaultFilter) => void;
  setSearchQuery: (q: string) => void;
  setSort: (sort: SortMode) => void;
  setSelectedItemId: (id: string | null) => void;
}

/* ================================================================== *
 *  Module-level auto-lock machinery
 * ================================================================== */

const TICK_MS = 5_000;
const ACTIVITY_THROTTLE_MS = 500;

let inactivityTimer: ReturnType<typeof setInterval> | null = null;
let activityListenerInstalled = false;
let lastTouchWrite = 0;
let touchCallback: (() => void) | null = null;

function installActivityListeners(touch: () => void): void {
  if (activityListenerInstalled) return;
  activityListenerInstalled = true;
  touchCallback = touch;

  const handler = (): void => {
    const nowMs = Date.now();
    if (nowMs - lastTouchWrite < ACTIVITY_THROTTLE_MS) return;
    lastTouchWrite = nowMs;
    touchCallback?.();
  };

  // Passive + capture so scrolling inside virtual lists still counts.
  const opts: AddEventListenerOptions = { passive: true, capture: true };
  window.addEventListener('mousedown', handler, opts);
  window.addEventListener('keydown', handler, opts);
  window.addEventListener('touchstart', handler, opts);
  window.addEventListener('scroll', handler, opts);
  window.addEventListener('pointerdown', handler, opts);
}

function startInactivityCheck(getState: () => VaultState): void {
  if (inactivityTimer !== null) return;
  inactivityTimer = setInterval(() => {
    const s = getState();
    if (!s.masterKey) return; // already locked
    const timeoutMs = s.autoLockMinutes * 60_000;
    if (Date.now() - s.lastActivity > timeoutMs) {
      s.lock();
    }
  }, TICK_MS);
}

function stopInactivityCheck(): void {
  if (inactivityTimer !== null) {
    clearInterval(inactivityTimer);
    inactivityTimer = null;
  }
}

/* ================================================================== *
 *  Store
 * ================================================================== */

export const useVaultStore = create<VaultState>()(
  persist(
    (set, get) => ({
      /* ---------------- initial state ---------------- */
      user: null,
      status: 'initialising',
      authHash: null,

      masterKey: null,
      vaultKey: null,

      profile: null,
      items: [],
      folders: [],

      loadingItems: false,
      loadingFolders: false,

      theme: 'dark',
      autoLockMinutes: 5,
      filter: 'all',
      searchQuery: '',
      sort: 'name',
      selectedItemId: null,

      lastActivity: Date.now(),

      /* ---------------- auth / session ---------------- */
      setUser: (user) =>
        set((prev) => {
          if (!user) {
            return {
              user: null,
              status: 'signed-out',
              authHash: null,
              masterKey: null,
              vaultKey: null,
              profile: null,
              items: [],
              folders: [],
              selectedItemId: null
            };
          }

          // Never transition out of 'signed-out' here: AuthView / LockView
          // drive that transition explicitly via setSession() right after a
          // successful sign-in / sign-up / unlock. Without this guard the
          // Firebase auth observer would briefly flip the UI to LockView
          // between the network call resolving and setSession() running.
          if (prev.status === 'signed-out') {
            return { user };
          }

          const nextStatus: AuthStatus =
            prev.status === 'unlocked' && prev.masterKey ? 'unlocked' : 'locked';
          return { user, status: nextStatus };
        }),

      setSession: ({ user, masterKey, vaultKey, authHash, profile }) => {
        set({
          user,
          masterKey,
          vaultKey,
          authHash,
          profile,
          status: 'unlocked',
          lastActivity: Date.now()
        });
        // Start the auto-lock machinery only after we have keys.
        installActivityListeners(() => get().touch());
        startInactivityCheck(get);
      },

      setItems: (items) => set({ items, loadingItems: false }),
      setFolders: (folders) => set({ folders, loadingFolders: false }),
      setLoadingItems: (loadingItems) => set({ loadingItems }),
      setLoadingFolders: (loadingFolders) => set({ loadingFolders }),

      /* ---------------- lock ---------------- */
      lock: () => {
        stopInactivityCheck();
        set((prev) => {
          const hasUser = Boolean(prev.user);
          return {
            status: hasUser ? 'locked' : 'signed-out',
            masterKey: null,
            vaultKey: null,
            authHash: null,
            profile: null,
            items: [],
            folders: [],
            loadingItems: false,
            loadingFolders: false,
            selectedItemId: null,
            searchQuery: ''
          };
        });
      },

      /* Full local sign-out: also drops the Firebase user reference. */
      signOutLocal: () => {
        stopInactivityCheck();
        set({
          user: null,
          status: 'signed-out',
          authHash: null,
          masterKey: null,
          vaultKey: null,
          profile: null,
          items: [],
          folders: [],
          loadingItems: false,
          loadingFolders: false,
          selectedItemId: null,
          searchQuery: ''
        });
      },

      /* ---------------- activity / config ---------------- */
      touch: () => set({ lastActivity: Date.now() }),

      setAutoLockMinutes: (minutes) => {
        set({ autoLockMinutes: minutes });
        // No-op if the timer is already running; the next tick picks up
        // the new value from state.
      },

      setTheme: (theme) => set({ theme }),

      /* ---------------- UI selection ---------------- */
      setFilter: (filter) => set({ filter, selectedItemId: null }),
      setSearchQuery: (searchQuery) => set({ searchQuery }),
      setSort: (sort) => set({ sort }),
      setSelectedItemId: (selectedItemId) => set({ selectedItemId })
    }),
    {
      name: 'locxy-prefs',
      storage: createJSONStorage(() => localStorage),
      // Persist ONLY non-sensitive UI preferences. Anything that touches
      // keys, the master password, AuthHash, profile, items or folders is
      // excluded by construction.
      partialize: (state) => ({
        theme: state.theme,
        autoLockMinutes: state.autoLockMinutes
      }),
      version: 1
    }
  )
);

/* ================================================================== *
 *  Convenience selectors
 * ================================================================== */

/** True when the vault is unlocked and ready for CRUD operations. */
export function isVaultUnlocked(state: VaultState = useVaultStore.getState()): boolean {
  return state.status === 'unlocked' && state.masterKey !== null && state.vaultKey !== null;
}

/** All items that aren't in the trash. */
export function getActiveItems(state: VaultState = useVaultStore.getState()): DecryptedVaultItem[] {
  return state.items.filter((i) => i.deletedAt === null);
}

/* ================================================================== *
 *  Browser lifecycle hooks (registered once)
 * ================================================================== */

if (typeof window !== 'undefined') {
  // Best-effort lock on tab close. The RAM is reclaimed by the browser
  // regardless, but this lets subscribers react and clears references
  // promptly (defense in depth against a slow tab teardown).
  const onHide = (): void => {
    if (useVaultStore.getState().masterKey) {
      useVaultStore.getState().lock();
    }
  };
  window.addEventListener('pagehide', onHide);
  window.addEventListener('beforeunload', onHide);
}

/* ================================================================== *
 *  Type export for consumers
 * ================================================================== */

export type { VaultState };