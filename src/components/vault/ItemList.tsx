import {
  ArrowUpDown,
  Folder as FolderIcon,
  Key,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  X
} from 'lucide-react';
import { useMemo } from 'react';

import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';
import { useVaultStore } from '@/store/useVaultStore';
import { useModalStore } from '@/store/useModalStore';
import { useFilteredItems } from '@/hooks/useFilteredItems';
import { ItemListItem } from './ItemListItem';
import type { ItemType, SortMode, VaultFilter } from '@/types/vault';
import { ITEM_TYPE_LABELS } from '@/types/vault';

const FIXED_LABELS: Partial<Record<string, string>> = {
  all: 'All items',
  favorites: 'Favorites',
  trash: 'Trash'
};

function viewTitle(filter: VaultFilter, folderName?: string): string {
  if (FIXED_LABELS[filter]) return FIXED_LABELS[filter]!;
  if (filter.startsWith('type:')) return ITEM_TYPE_LABELS[filter.slice(5) as ItemType];
  if (filter.startsWith('folder:')) return folderName ?? 'Folder';
  return 'Vault';
}

function viewDescription(filter: VaultFilter): string {
  if (filter === 'trash') {
    return 'Deleted items are automatically purged after 30 days.';
  }
  if (filter === 'favorites') {
    return 'Pinned credentials and records for quick access.';
  }
  if (filter.startsWith('type:')) {
    const label = ITEM_TYPE_LABELS[filter.slice(5) as ItemType].toLowerCase();
    return `Encrypted ${label} records stored in your vault.`;
  }
  if (filter.startsWith('folder:')) {
    return 'Encrypted items organized inside this folder.';
  }
  return 'End-to-end encrypted credentials and records stored locally.';
}

export function ItemList() {
  const items = useFilteredItems();
  const allItems = useVaultStore((s) => s.items);
  const filter = useVaultStore((s) => s.filter);
  const setFilter = useVaultStore((s) => s.setFilter);
  const searchQuery = useVaultStore((s) => s.searchQuery);
  const setSearchQuery = useVaultStore((s) => s.setSearchQuery);
  const sort = useVaultStore((s) => s.sort);
  const setSort = useVaultStore((s) => s.setSort);
  const selectedId = useVaultStore((s) => s.selectedItemId);
  const setSelectedId = useVaultStore((s) => s.setSelectedItemId);
  const folders = useVaultStore((s) => s.folders);
  const openCreate = useModalStore((s) => s.openCreateItem);

  const folderId = filter.startsWith('folder:') ? filter.slice(7) : undefined;
  const folderName = folderId ? folders.find((f) => f.id === folderId)?.name : undefined;
  const title = viewTitle(filter, folderName);
  const description = viewDescription(filter);
  const isTrash = filter === 'trash';

  const counts = useMemo(() => {
    const active = allItems.filter((i) => i.deletedAt === null);
    return {
      all: active.length,
      favorites: active.filter((i) => i.favorite).length,
      trash: allItems.filter((i) => i.deletedAt !== null).length
    };
  }, [allItems]);

  const quickFilters: Array<{ id: VaultFilter; label: string; count?: number }> = [
    { id: 'all', label: 'All', count: counts.all },
    { id: 'favorites', label: 'Favorites', count: counts.favorites },
    { id: 'type:login', label: 'Logins' },
    { id: 'type:card', label: 'Cards' },
    { id: 'type:note', label: 'Notes' },
    { id: 'type:sshKey', label: 'SSH' },
    { id: 'trash', label: 'Trash', count: counts.trash }
  ];

  return (
    <div className="h-full overflow-y-auto bg-canvas scrollbar-thin">
      <div className="mx-auto max-w-3xl space-y-4 p-4 md:p-5">
        {/* Header matching Vault Health */}
        <header className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                {isTrash ? (
                  <Trash2 className="h-5 w-5 text-danger" aria-hidden />
                ) : folderId ? (
                  <FolderIcon className="h-5 w-5 text-brand" aria-hidden />
                ) : (
                  <Key className="h-5 w-5 text-brand" aria-hidden />
                )}
                <h1 className="text-xl font-semibold text-ink md:text-2xl">{title}</h1>
                <span className="rounded-full bg-brand/15 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-brand">
                  {items.length}
                </span>
              </div>
              <p className="mt-1 text-sm text-muted">{description}</p>
            </div>
          </div>

          {!isTrash && (
            <Button
              variant="secondary"
              fullWidth
              onClick={() => openCreate()}
              className="h-10 rounded-xl border-line bg-surface text-ink hover:bg-elevated"
            >
              <Plus className="h-4 w-4 text-brand" aria-hidden />
              <span>New item</span>
            </Button>
          )}
        </header>

        {/* Search, Filter & Sort Card */}
        <section className="space-y-3 rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                aria-hidden
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search vault…"
                className="h-10 w-full rounded-xl border border-line bg-elevated pl-9 pr-8 text-sm text-ink placeholder:text-muted/60 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/40"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="relative shrink-0">
              <ArrowUpDown
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted"
                aria-hidden
              />
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as SortMode)}
                aria-label="Sort items"
                className="h-10 rounded-xl border border-line bg-elevated pl-8 pr-3 text-xs font-medium text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/40"
              >
                <option value="name">Name</option>
                <option value="updated">Updated</option>
                <option value="created">Created</option>
              </select>
            </div>
          </div>

          {/* Filter Pills (quick switching on mobile & desktop) */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            {quickFilters.map((f) => {
              const active = filter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className={cn(
                    'inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors',
                    active
                      ? 'border-brand/40 bg-brand/15 text-brand'
                      : 'border-line bg-elevated/70 text-muted hover:bg-elevated hover:text-ink'
                  )}
                >
                  <span>{f.label}</span>
                  {f.count !== undefined && f.count > 0 && (
                    <span
                      className={cn(
                        'rounded-full px-1.5 py-0.2 text-[10px] tabular-nums',
                        active ? 'bg-brand/20 text-brand' : 'bg-surface text-muted'
                      )}
                    >
                      {f.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* Vault Item Cards */}
        {items.length === 0 ? (
          <section className="rounded-2xl border border-line bg-surface p-8 text-center">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-brand/10 text-brand">
              <ShieldCheck className="h-5 w-5" aria-hidden />
            </div>
            {isTrash ? (
              <>
                <p className="text-sm font-semibold text-ink">Trash is empty</p>
                <p className="mt-1 text-xs text-muted">
                  Deleted items will appear here before permanent removal.
                </p>
              </>
            ) : searchQuery ? (
              <>
                <p className="text-sm font-semibold text-ink">No matching items</p>
                <p className="mt-1 text-xs text-muted">
                  No vault entries match “{searchQuery}”.
                </p>
              </>
            ) : (
              <>
                <p className="text-sm font-semibold text-ink">No items in this view</p>
                <p className="mt-1 text-xs text-muted">
                  Create your first encrypted entry to get started.
                </p>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => openCreate()}
                  className="mt-4"
                >
                  <Plus className="h-4 w-4" />
                  Create item
                </Button>
              </>
            )}
          </section>
        ) : (
          <div className="space-y-3">
            {items.map((item) => (
              <ItemListItem
                key={item.id}
                item={item}
                active={selectedId === item.id}
                onClick={() => setSelectedId(item.id)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}