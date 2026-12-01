import { create } from 'zustand';
import type { ToastKind } from '@/types/vault';

export interface RichToast {
  id: string;
  message: string;
  detail?: string;
  kind: ToastKind;
  durationMs: number;
}

interface ToastState {
  toasts: RichToast[];
  push: (message: string, kind?: ToastKind, detail?: string) => void;
  dismiss: (id: string) => void;
}

export const useToastStore = create<ToastState>((set) => ({
  toasts: [],
  push: (message, kind = 'info', detail) => {
    const id = crypto.randomUUID();
    const durationMs = kind === 'error' ? 5000 : 3500;
    set((s) => ({
      toasts: [...s.toasts.slice(-3), { id, message, detail, kind, durationMs }]
    }));
    window.setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, durationMs);
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }))
}));

export const toast = {
  success: (m: string, detail?: string) =>
    useToastStore.getState().push(m, 'success', detail),
  error: (m: string, detail?: string) =>
    useToastStore.getState().push(m, 'error', detail),
  info: (m: string, detail?: string) =>
    useToastStore.getState().push(m, 'info', detail)
};