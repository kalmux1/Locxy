import { useEffect } from 'react';
import { useVaultStore } from '@/store/useVaultStore';
import {
  purgeExpiredTrash,
  subscribeToFolders,
  subscribeToItems
} from '@/services/vaultService';

/**
 * While the vault is unlocked, mirror Firestore item/folder snapshots into
 * the RAM-only store. Unsubscribes the moment the vault locks.
 */
export function useVaultSync(): void {
  const status = useVaultStore((s) => s.status);
  const userId = useVaultStore((s) => s.user?.uid);
  const vaultKey = useVaultStore((s) => s.vaultKey);
  const setItems = useVaultStore((s) => s.setItems);
  const setFolders = useVaultStore((s) => s.setFolders);
  const setLoadingItems = useVaultStore((s) => s.setLoadingItems);
  const setLoadingFolders = useVaultStore((s) => s.setLoadingFolders);

  useEffect(() => {
    if (status !== 'unlocked' || !userId || !vaultKey) return;

    setLoadingItems(true);
    setLoadingFolders(true);

    const unsubItems = subscribeToItems(
      userId,
      vaultKey,
      (items) => setItems(items),
      (err) => {
        console.error('[Locxy] Failed to sync items', err);
        setLoadingItems(false);
      }
    );

    const unsubFolders = subscribeToFolders(
      userId,
      vaultKey,
      (folders) => setFolders(folders),
      (err) => {
        console.error('[Locxy] Failed to sync folders', err);
        setLoadingFolders(false);
      }
    );

    void purgeExpiredTrash(userId).catch(() => {
      /* best-effort; runs again on next unlock */
    });

    return () => {
      unsubItems();
      unsubFolders();
    };
  }, [status, userId, vaultKey, setItems, setFolders, setLoadingItems, setLoadingFolders]);
}