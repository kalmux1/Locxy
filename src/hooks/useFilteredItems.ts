import { useMemo } from 'react';
import { useVaultStore } from '@/store/useVaultStore';
import type { DecryptedVaultItem, ItemType, VaultFilter } from '@/types/vault';

function matchesFilter(item: DecryptedVaultItem, filter: VaultFilter): boolean {
  if (filter === 'trash') return item.deletedAt !== null;
  if (item.deletedAt !== null) return false;
  if (filter === 'all') return true;
  if (filter === 'favorites') return item.favorite;
  if (filter.startsWith('folder:')) return item.folderId === filter.slice(7);
  if (filter.startsWith('type:')) return item.type === (filter.slice(5) as ItemType);
  return true;
}

function displayName(item: DecryptedVaultItem): string {
  return item.payload.name || '(No name)';
}

function searchText(item: DecryptedVaultItem): string {
  const p = item.payload;
  const parts: string[] = [p.name, p.notes];
  if (p.type === 'login') {
    parts.push(p.login.username);
    for (const u of p.login.uris) parts.push(u.uri);
  } else if (p.type === 'identity') {
    parts.push(p.identity.firstName, p.identity.lastName, p.identity.email, p.identity.company);
  } else if (p.type === 'card') {
    parts.push(p.card.cardholderName, p.card.number.slice(-4));
  } else if (p.type === 'sshKey') {
    parts.push(p.sshKey.fingerprint);
  }
  return parts.join(' ').toLowerCase();
}

export function useFilteredItems(): DecryptedVaultItem[] {
  const items = useVaultStore((s) => s.items);
  const filter = useVaultStore((s) => s.filter);
  const query = useVaultStore((s) => s.searchQuery);
  const sort = useVaultStore((s) => s.sort);

  return useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = items.filter((it) => {
      if (!matchesFilter(it, filter)) return false;
      if (q && !searchText(it).includes(q)) return false;
      return true;
    });

    filtered.sort((a, b) => {
      if (sort === 'name') return displayName(a).localeCompare(displayName(b));
      if (sort === 'created') return b.createdAt - a.createdAt;
      return b.updatedAt - a.updatedAt;
    });

    return filtered;
  }, [items, filter, query, sort]);
}