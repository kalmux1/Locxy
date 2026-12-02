import { Plus, Search } from 'lucide-react';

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

export function ItemList() {
  const items = useFilteredItems();
  const filter = useVaultStore((s) => s.filter);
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
  const isTrash = filter === 'trash';

  return (
    <div className="flex h-full flex-col bg-canvas bg-vault-grid">
      <div className="shrink-0 border-b border-line bg-surface/80 px-3 py-3 backdrop-blur-md">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-ink">
            {title}
            <span className="ml-2 rounded-full bg-elevated px-1.5 py-0.5 text-[10px] font-medium text-muted">
              {items.length}
            </span>
          </h2>
          {!isTrash && (
            <button
              type="button"
              onClick={() => openCreate()}
              aria-label="New item"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-brand-ink hover:bg-brand/90"
            >
              <Plus className="h-4 w-4" />
            </button>
          )}
        </div>

        {!isTrash && (
          <div className="space-y-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted"
                aria-hidden
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search vault…"
                className="h-9 w-full rounded-lg border border-line bg-elevated/90 pl-8 pr-3 text-xs text-ink placeholder:text-muted/60 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/40"
              />
            </div>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as SortMode)}
              aria-label="Sort items"
              className="h-8 w-full rounded-lg border border-line bg-elevated/90 px-2 text-xs text-ink focus:border-brand focus:outline-none"
            >
              <option value="name">Sort: Name</option>
              <option value="updated">Sort: Recently updated</option>
              <option value="created">Sort: Recently created</option>
            </select>
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">
        {items.length === 0 ? (
          <div className="px-4 py-10 text-center">
            {isTrash ? (
              <p className="text-xs text-muted">Trash is empty.</p>
            ) : searchQuery ? (
              <p className="text-xs text-muted">No items match “{searchQuery}”.</p>
            ) : (
              <>
                <p className="text-sm font-medium text-ink">No items yet</p>
                <p className="mt-1 text-xs text-muted">Create your first item to get started.</p>
                <button
                  type="button"
                  onClick={() => openCreate()}
                  className="mt-4 rounded-lg bg-brand px-4 py-2 text-xs font-medium text-brand-ink hover:bg-brand/90"
                >
                  Create item
                </button>
              </>
            )}
          </div>
        ) : (
          items.map((item) => (
            <ItemListItem
              key={item.id}
              item={item}
              active={selectedId === item.id}
              onClick={() => setSelectedId(item.id)}
            />
          ))
        )}
      </div>
    </div>
  );
}