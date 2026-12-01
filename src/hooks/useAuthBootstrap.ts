import { useEffect } from 'react';
import { useVaultStore } from '@/store/useVaultStore';
import { observeAuthState } from '@/services/authService';

/**
 * Wires Firebase Auth → useVaultStore.setUser. Runs once at App mount.
 * See the "Corrections" section below — `setUser` in Batch 3 must not
 * transition out of 'signed-out' (AuthView drives that via setSession).
 */
export function useAuthBootstrap(): void {
  const setUser = useVaultStore((s) => s.setUser);

  useEffect(() => {
    const unsubscribe = observeAuthState((user) => setUser(user));
    return unsubscribe;
  }, [setUser]);
}