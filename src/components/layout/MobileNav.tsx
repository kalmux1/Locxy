import { BarChart3, Key, Send, Settings as SettingsIcon, Wand2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

import { cn } from '@/lib/utils';
import { useNavigationStore, type AppView } from '@/store/useNavigationStore';

interface Tab {
  id: AppView;
  label: string;
  icon: LucideIcon;
}

const TABS: readonly Tab[] = [
  { id: 'vault', label: 'Vault', icon: Key },
  { id: 'generator', label: 'Generate', icon: Wand2 },
  { id: 'send', label: 'Send', icon: Send },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: SettingsIcon }
];

export function MobileNav() {
  const activeView = useNavigationStore((s) => s.activeView);
  const setActiveView = useNavigationStore((s) => s.setActiveView);

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur-md md:hidden pb-safe"
      aria-label="Primary navigation"
    >
      <div className="grid grid-cols-5">
        {TABS.map(({ id, label, icon: Icon }) => {
          const active = activeView === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveView(id)}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'tap flex min-h-[56px] flex-col items-center justify-center gap-1 py-2',
                active ? 'text-brand' : 'text-muted'
              )}
            >
              <Icon
                className={cn('h-5 w-5', active && 'fill-brand/15')}
                aria-hidden
              />
              <span className="text-[10px] font-medium">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}