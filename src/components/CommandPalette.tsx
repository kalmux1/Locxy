import {
  BarChart3,
  Key,
  Lock,
  LogOut,
  Search,
  Send,
  Settings as SettingsIcon,
  Sun,
  Wand2
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';

import { cn } from '@/lib/utils';
import { useVaultStore } from '@/store/useVaultStore';
import { useNavigationStore } from '@/store/useNavigationStore';
import { useTheme } from '@/hooks/useTheme';
import { signOut } from '@/services/authService';

interface Command {
  id: string;
  label: string;
  group: 'Navigate' | 'Actions';
  icon: LucideIcon;
  run: () => void;
}

export function CommandPalette() {
  const paletteOpen = useNavigationStore((s) => s.paletteOpen);
  const setPaletteOpen = useNavigationStore((s) => s.setPaletteOpen);
  const setActiveView = useNavigationStore((s) => s.setActiveView);

  const lock = useVaultStore((s) => s.lock);
  const signOutLocal = useVaultStore((s) => s.signOutLocal);
  const { setTheme, isDark } = useTheme();

  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (paletteOpen) {
      setQuery('');
      setSelected(0);
      const t = window.setTimeout(() => inputRef.current?.focus(), 30);
      return () => window.clearTimeout(t);
    }
  }, [paletteOpen]);

  const commands: Command[] = useMemo(
    () => [
      { id: 'nav-vault', group: 'Navigate', label: 'Go to Vault', icon: Key, run: () => setActiveView('vault') },
      { id: 'nav-generator', group: 'Navigate', label: 'Go to Generator', icon: Wand2, run: () => setActiveView('generator') },
      { id: 'nav-send', group: 'Navigate', label: 'Go to Send', icon: Send, run: () => setActiveView('send') },
      { id: 'nav-reports', group: 'Navigate', label: 'Go to Reports', icon: BarChart3, run: () => setActiveView('reports') },
      { id: 'nav-settings', group: 'Navigate', label: 'Go to Settings', icon: SettingsIcon, run: () => setActiveView('settings') },
      { id: 'theme', group: 'Actions', label: isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode', icon: Sun, run: () => setTheme(isDark ? 'light' : 'dark') },
      { id: 'lock', group: 'Actions', label: 'Lock Vault', icon: Lock, run: () => lock() },
      {
        id: 'signout',
        group: 'Actions',
        label: 'Sign Out',
        icon: LogOut,
        run: () => {
          void signOut().catch(() => {});
          signOutLocal();
        }
      }
    ],
    [setActiveView, setTheme, isDark, lock, signOutLocal]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter((c) => c.label.toLowerCase().includes(q));
  }, [commands, query]);

  useEffect(() => {
    if (selected >= filtered.length) setSelected(Math.max(0, filtered.length - 1));
  }, [filtered.length, selected]);

  const close = () => setPaletteOpen(false);

  const invoke = (cmd: Command) => {
    cmd.run();
    close();
  };

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelected((i) => Math.min(i + 1, filtered.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelected((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const cmd = filtered[selected];
      if (cmd) invoke(cmd);
    } else if (e.key === 'Escape') {
      close();
    }
  };

  if (!paletteOpen) return null;

  const grouped = filtered.reduce<Record<string, Command[]>>((acc, cmd) => {
    (acc[cmd.group] ??= []).push(cmd);
    return acc;
  }, {});

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh] animate-fade-in"
      onClick={close}
      role="presentation"
    >
      <div className="fixed inset-0 bg-black/65 backdrop-blur-sm" aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={onKeyDown}
        className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl animate-rise"
      >
        <div className="flex h-14 items-center gap-2 border-b border-line px-4">
          <Search className="h-4 w-4 shrink-0 text-muted" aria-hidden />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a command or search…"
            className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted/70"
            aria-label="Command input"
          />
          <kbd className="rounded border border-line px-1.5 py-0.5 text-[10px] text-muted">
            Esc
          </kbd>
        </div>

        <div className="max-h-[60vh] overflow-y-auto py-2 scrollbar-thin">
          {filtered.length === 0 && (
            <p className="px-4 py-8 text-center text-sm text-muted">No matching commands</p>
          )}

          {Object.entries(grouped).map(([group, cmds]) => (
            <div key={group} className="mb-1">
              <div className="px-4 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted">
                {group}
              </div>
              {cmds.map((cmd) => {
                const idx = filtered.indexOf(cmd);
                const isSelected = idx === selected;
                const Icon = cmd.icon;
                return (
                  <button
                    key={cmd.id}
                    type="button"
                    onClick={() => invoke(cmd)}
                    onMouseEnter={() => setSelected(idx)}
                    className={cn(
                      'flex w-full items-center gap-3 px-4 py-2 text-left text-sm',
                      isSelected ? 'bg-elevated text-ink' : 'text-ink/90'
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0 text-muted" aria-hidden />
                    <span className="flex-1">{cmd.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}