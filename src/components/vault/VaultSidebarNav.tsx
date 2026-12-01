import {
  Folder as FolderIcon,
  FolderPlus,
  Pencil,
  Star,
  Trash2
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useMemo } from 'react';

import { cn } from '@/lib/utils';
import { useVaultStore } from '@/store/useVaultStore';
import { useModalStore } from '@/store/useModalStore';
import type { ItemType, VaultFilter } from '@/types/vault';
import { ITEM_TYPE_LABELS } from '@/types/vault';

interface NavRowProps {
  label: string;
  value: VaultFilter;
  icon?: LucideIcon;
  badge?: number;
  onEdit?: () => void;
}

export function VaultSidebarNav() {
  const filter = useVaultStore((s) => s.filter);
  const setFilter = useVaultStore((s) => s.setFilter);
  const items = useVaultStore((s) => s.items);
  const folders = useVaultStore((s) => s.folders);
  const openCreateFolder = useModalStore((s) => s.openCreateFolder);
  const openEditFolder = useModalStore((s) => s.openEditFolder);

  const counts = useMemo(() => {
    const active = items.filter((i) => i.deletedAt === null);
    const byType: Record<string, number> = {};
    const byFolder: Record<string, number> = {};
    for (const it of active) {
      byType[it.type] = (byType[it.type] ?? 0) + 1;
      if (it.folderId) byFolder[it.folderId] = (byFolder[it.folderId] ?? 0) + 1;
    }
    return {
      total: active.length,
      favorites: active.filter((i) => i.favorite).length,
      trash: items.filter((i) => i.deletedAt !== null).length,
      byType,
      byFolder
    };
  }, [items]);

  const NavRow = ({ label, value, icon: Icon, badge, onEdit }: NavRowProps) => {
    const active = filter === value;
    return (
      <div className="group flex items-center gap-1">
        <button
          type="button"
          onClick={() => setFilter(value)}
          aria-current={active ? 'page' : undefined}
          className={cn(
            'flex flex-1 items-center gap-2.5 rounded-md px-2 py-1.5 text-xs font-medium',
            active ? 'bg-brand/10 text-brand' : 'text-muted hover:bg-elevated hover:text-ink'
          )}
        >
          {Icon && <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />}
          <span className="flex-1 truncate text-left">{label}</span>
          {badge !== undefined && badge > 0 && (
            <span
              className={cn(
                'rounded px-1.5 py-0.5 text-[10px] tabular-nums',
                active ? 'bg-brand/20 text-brand' : 'bg-elevated text-muted'
              )}
            >
              {badge}
            </span>
          )}
        </button>
        {onEdit && (
          <button
            type="button"
            onClick={onEdit}
            aria-label={`Edit ${label}`}
            className="hidden h-5 w-5 shrink-0 items-center justify-center rounded text-muted hover:bg-elevated hover:text-ink group-hover:inline-flex"
          >
            <Pencil className="h-3 w-3" />
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="mt-3 space-y-3 border-t border-line pt-3">
      <div>
        <NavRow label="All items" value="all" icon={FolderIcon} badge={counts.total} />
        <NavRow label="Favorites" value="favorites" icon={Star} badge={counts.favorites} />
      </div>

      <div>
        <div className="mb-1 px-2 text-[10px] font-semibold uppercase tracking-wider text-muted">
          Types
        </div>
        {(Object.keys(ITEM_TYPE_LABELS) as ItemType[]).map((t) => (
          <NavRow
            key={t}
            label={ITEM_TYPE_LABELS[t]}
            value={`type:${t}` as VaultFilter}
            badge={counts.byType[t] ?? 0}
          />
        ))}
      </div>

      <div>
        <div className="mb-1 flex items-center justify-between px-2">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">
            Folders
          </span>
          <button
            type="button"
            onClick={openCreateFolder}
            aria-label="New folder"
            className="inline-flex h-5 w-5 items-center justify-center rounded text-muted hover:bg-elevated hover:text-ink"
          >
            <FolderPlus className="h-3.5 w-3.5" />
          </button>
        </div>
        {folders.length === 0 && (
          <p className="px-2 py-1 text-[11px] text-muted/70">No folders yet</p>
        )}
        {folders.map((f) => (
          <NavRow
            key={f.id}
            label={f.name}
            value={`folder:${f.id}` as VaultFilter}
            icon={FolderIcon}
            badge={counts.byFolder[f.id] ?? 0}
            onEdit={() => openEditFolder(f.id)}
          />
        ))}
      </div>

      <div>
        <NavRow label="Trash" value="trash" icon={Trash2} badge={counts.trash} />
      </div>
    </div>
  );
}