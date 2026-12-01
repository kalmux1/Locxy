import {
  BarChart3,
  Key,
  Lock,
  LogOut,
  Send,
  Settings as SettingsIcon,
  Wand2
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

import { cn } from '@/lib/utils';
import { useVaultStore } from '@/store/useVaultStore';
import { useNavigationStore, type AppView } from '@/store/useNavigationStore';
import { signOut } from '@/services/authService';
import { Logo } from '@/components/ui/Logo';
import { VaultSidebarNav } from '@/components/vault/VaultSidebarNav';

interface NavItem {
  id: AppView;
  label: string;
  icon: LucideIcon;
}

const NAV_ITEMS: readonly NavItem[] = [
  { id: 'vault', label: 'Vault', icon: Key },
  { id: 'generator', label: 'Generator', icon: Wand2 },
  { id: 'send', label: 'Send', icon: Send },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: SettingsIcon }
];

function SidebarContent() {
  const activeView = useNavigationStore((s) => s.activeView);
  const setActiveView = useNavigationStore((s) => s.setActiveView);
  const setDrawerOpen = useNavigationStore((s) => s.setDrawerOpen);

  const email = useVaultStore((s) => s.user?.email);
  const lock = useVaultStore((s) => s.lock);
  const signOutLocal = useVaultStore((s) => s.signOutLocal);

  const handleLock = () => {
    setDrawerOpen(false);
    lock();
  };

  const handleSignOut = async () => {
    setDrawerOpen(false);
    try {
      await signOut();
    } catch {
      /* ignore */
    }
    signOutLocal();
  };

  return (
    <>
      <div className="flex h-16 shrink-0 items-center gap-3 border-b border-line px-5">
        <Logo size="sm" />
        <span className="text-lg font-semibold tracking-tight text-ink">Locxy</span>
      </div>

      <nav className="min-h-0 flex-1 overflow-y-auto px-2 py-3 scrollbar-thin">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = activeView === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setActiveView(id);
                setDrawerOpen(false);
              }}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'mb-1 flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium',
                active
                  ? 'bg-brand/10 text-brand'
                  : 'text-muted hover:bg-elevated hover:text-ink'
              )}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden />
              <span>{label}</span>
            </button>
          );
        })}

        {activeView === 'vault' && <VaultSidebarNav />}
      </nav>

      <div className="shrink-0 space-y-1 border-t border-line p-2">
        <button
          type="button"
          onClick={handleLock}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted hover:bg-elevated hover:text-ink"
        >
          <Lock className="h-4 w-4 shrink-0" aria-hidden />
          <span>Lock vault</span>
        </button>
        <button
          type="button"
          onClick={handleSignOut}
          title={email ? `Sign out of ${email}` : 'Sign out'}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted hover:bg-elevated hover:text-danger"
        >
          <LogOut className="h-4 w-4 shrink-0" aria-hidden />
          <span className="truncate">{email ?? 'Sign out'}</span>
        </button>
      </div>
    </>
  );
}

export function Sidebar() {
  return (
    <aside className="hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-surface lg:flex">
      <SidebarContent />
    </aside>
  );
}

export function SidebarDrawer() {
  const drawerOpen = useNavigationStore((s) => s.drawerOpen);
  const setDrawerOpen = useNavigationStore((s) => s.setDrawerOpen);

  return (
    <>
      <div
        onClick={() => setDrawerOpen(false)}
        aria-hidden
        className={cn(
          'fixed inset-0 z-40 bg-black/60 backdrop-blur-sm transition-opacity duration-200 lg:hidden',
          drawerOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
        )}
      />
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col border-r border-line bg-surface transition-transform duration-300 ease-out lg:hidden',
          drawerOpen ? 'translate-x-0' : '-translate-x-full'
        )}
        aria-hidden={!drawerOpen}
      >
        <SidebarContent />
      </aside>
    </>
  );
}