import { create } from 'zustand';
import type { ItemType } from '@/types/vault';

interface ItemModalState {
  open: boolean;
  mode: 'create' | 'edit';
  type: ItemType;
  itemId: string | null;
}

interface FolderModalState {
  open: boolean;
  folderId: string | null;
}

interface ModalStore {
  itemModal: ItemModalState;
  folderModal: FolderModalState;
  openCreateItem: (type?: ItemType) => void;
  openEditItem: (itemId: string, type: ItemType) => void;
  closeItemModal: () => void;
  openCreateFolder: () => void;
  openEditFolder: (folderId: string) => void;
  closeFolderModal: () => void;
}

export const useModalStore = create<ModalStore>((set) => ({
  itemModal: { open: false, mode: 'create', type: 'login', itemId: null },
  folderModal: { open: false, folderId: null },
  openCreateItem: (type = 'login') =>
    set({ itemModal: { open: true, mode: 'create', type, itemId: null } }),
  openEditItem: (itemId, type) =>
    set({ itemModal: { open: true, mode: 'edit', type, itemId } }),
  closeItemModal: () => set((s) => ({ itemModal: { ...s.itemModal, open: false } })),
  openCreateFolder: () => set({ folderModal: { open: true, folderId: null } }),
  openEditFolder: (folderId) => set({ folderModal: { open: true, folderId } }),
  closeFolderModal: () => set({ folderModal: { open: false, folderId: null } })
}));