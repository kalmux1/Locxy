import { create } from 'zustand';

export type AppView = 'vault' | 'generator' | 'send' | 'reports' | 'settings';

interface NavigationState {
  activeView: AppView;
  paletteOpen: boolean;
  drawerOpen: boolean;
  setActiveView: (view: AppView) => void;
  setPaletteOpen: (open: boolean) => void;
  setDrawerOpen: (open: boolean) => void;
}

export const useNavigationStore = create<NavigationState>((set) => ({
  activeView: 'vault',
  paletteOpen: false,
  drawerOpen: false,
  setActiveView: (view) => set({ activeView: view, drawerOpen: false }),
  setPaletteOpen: (open) => set({ paletteOpen: open }),
  setDrawerOpen: (open) => set({ drawerOpen: open })
}));