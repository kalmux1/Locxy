import { cn } from '@/lib/utils';
import { useVaultStore } from '@/store/useVaultStore';
import { ItemList } from '@/components/vault/ItemList';
import { DetailPane } from '@/components/vault/DetailPane';

export function VaultView() {
  const selectedId = useVaultStore((s) => s.selectedItemId);

  return (
    <div className="flex h-full">
      <div
        className={cn(
          'w-full shrink-0 flex-col border-r border-line bg-canvas bg-vault-grid md:flex md:w-80 lg:w-96',
          selectedId ? 'hidden md:flex' : 'flex'
        )}
      >
        <ItemList />
      </div>

      <div
        className={cn(
          'min-w-0 flex-1 bg-canvas md:flex',
          selectedId ? 'flex' : 'hidden md:flex'
        )}
      >
        <DetailPane />
      </div>
    </div>
  );
}