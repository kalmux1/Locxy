import { create } from 'zustand';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning';
}

interface ConfirmState {
  open: boolean;
  options: ConfirmOptions | null;
  resolver: ((accepted: boolean) => void) | null;
  ask: (options: ConfirmOptions) => Promise<boolean>;
  respond: (accepted: boolean) => void;
}

export const useConfirmStore = create<ConfirmState>((set, get) => ({
  open: false,
  options: null,
  resolver: null,
  ask: (options) => {
    const prev = get().resolver;
    if (prev) prev(false);
    return new Promise<boolean>((resolve) => {
      set({
        open: true,
        options,
        resolver: resolve
      });
    });
  },
  respond: (accepted) => {
    const resolve = get().resolver;
    set({ open: false, resolver: null });
    resolve?.(accepted);
  }
}));

export function confirmAction(options: ConfirmOptions): Promise<boolean> {
  return useConfirmStore.getState().ask(options);
}