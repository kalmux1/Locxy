import { CheckCircle2, Info, ShieldAlert, X } from 'lucide-react';
import { useToastStore } from '@/store/useToastStore';
import { cn } from '@/lib/utils';

const ICONS = {
  success: CheckCircle2,
  error: ShieldAlert,
  info: Info
} as const;

export function ToastContainer() {
  const toasts = useToastStore((s) => s.toasts);
  const dismiss = useToastStore((s) => s.dismiss);
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-3 z-[90] flex flex-col items-center gap-2.5 px-3 pt-safe md:inset-x-auto md:bottom-11 md:right-5 md:top-auto md:items-end md:px-0"
    >
      {toasts.map((t) => {
        const Icon = ICONS[t.kind];
        return (
          <div
            key={t.id}
            role="status"
            className={cn(
              'pointer-events-auto relative w-full max-w-sm overflow-hidden rounded-xl border glass shadow-2xl animate-toast-in',
              t.kind === 'success' && 'border-success/40',
              t.kind === 'error' && 'border-danger/50',
              t.kind === 'info' && 'border-brand/35'
            )}
          >
            <div className="flex items-start gap-3 px-3.5 py-3">
              <div
                className={cn(
                  'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg',
                  t.kind === 'success' && 'bg-success/15 text-success',
                  t.kind === 'error' && 'bg-danger/15 text-danger',
                  t.kind === 'info' && 'bg-brand/15 text-brand'
                )}
              >
                <Icon className="h-4 w-4" aria-hidden />
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-ink">{t.message}</p>
                {t.detail && (
                  <p className="mt-0.5 text-xs leading-relaxed text-muted">{t.detail}</p>
                )}
              </div>

              <button
                type="button"
                onClick={() => dismiss(t.id)}
                aria-label="Dismiss notification"
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-muted transition hover:bg-elevated hover:text-ink"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Animated shrink progress bar */}
            <div className="h-0.5 w-full bg-elevated">
              <div
                style={{
                  animation: `locxy-shrink ${t.durationMs}ms linear forwards`,
                  transformOrigin: 'left'
                }}
                className={cn(
                  'h-full w-full',
                  t.kind === 'success' && 'bg-success',
                  t.kind === 'error' && 'bg-danger',
                  t.kind === 'info' && 'bg-brand'
                )}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}