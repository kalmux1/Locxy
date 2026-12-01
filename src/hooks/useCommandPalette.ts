import { useEffect } from 'react';
import { useNavigationStore } from '@/store/useNavigationStore';

export function useCommandPalette(): void {
  const setPaletteOpen = useNavigationStore((s) => s.setPaletteOpen);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen(true);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [setPaletteOpen]);
}