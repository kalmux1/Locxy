import { Lock, Menu, Moon, Search, Sun } from 'lucide-react';

import { useVaultStore } from '@/store/useVaultStore';
import { useNavigationStore } from '@/store/useNavigationStore';
import { useTheme } from '@/hooks/useTheme';

export function Header() {
  const setPaletteOpen = useNavigationStore((s) => s.setPaletteOpen);
  const setDrawerOpen = useNavigationStore((s) => s.setDrawerOpen);
  const { setTheme, isDark } = useTheme();
  const lock = useVaultStore((s) => s.lock);

  const toggleTheme = () => setTheme(isDark ? 'light' : 'dark');

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-line bg-canvas/85 px-3 backdrop-blur-md pt-safe md:h-16 md:gap-3 md:px-6">
      {/* Tablet-only drawer trigger */}
      <button
        type="button"
        onClick={() => setDrawerOpen(true)}
        aria-label="Open navigation"
        className="hidden h-10 w-10 items-center justify-center rounded-lg text-muted hover:bg-elevated hover:text-ink md:inline-flex lg:hidden"
      >
        <Menu className="h-5 w-5" aria-hidden />
      </button>

      {/* Search / palette trigger */}
      <button
        type="button"
        onClick={() => setPaletteOpen(true)}
        className="flex h-10 flex-1 items-center gap-2 rounded-lg border border-line bg-elevated/50 px-3 text-sm text-muted transition hover:bg-elevated hover:text-ink md:max-w-md"
      >
        <Search className="h-4 w-4 shrink-0" aria-hidden />
        <span className="flex-1 truncate text-left">Search Locxy…</span>
        <kbd className="hidden items-center gap-0.5 rounded border border-line bg-surface px-1.5 py-0.5 text-[10px] font-medium md:inline-flex">
          <span className="text-sm leading-none">⌘</span>K
        </kbd>
      </button>

      <div className="ml-auto flex items-center gap-0.5">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-muted hover:bg-elevated hover:text-ink"
        >
          {isDark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
        </button>
        <button
          type="button"
          onClick={lock}
          aria-label="Lock vault"
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-muted hover:bg-elevated hover:text-ink"
        >
          <Lock className="h-5 w-5" />
        </button>
      </div>
    </header>
  );
}