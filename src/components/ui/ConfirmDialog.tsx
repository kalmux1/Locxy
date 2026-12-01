import { AlertTriangle, Trash2, X } from 'lucide-react';
import { useEffect } from 'react';

import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';
import { useConfirmStore } from '@/store/useConfirmStore';

export function ConfirmDialog() {
  const open = useConfirmStore((s) => s.open);
  const options = useConfirmStore((s) => s.options);
  const respond = useConfirmStore((s) => s.respond);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        respond(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, respond]);

  if (!open || !options) return null;

  const isDanger = (options.variant ?? 'danger') === 'danger';
  const Icon = isDanger ? Trash2 : AlertTriangle;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4"
      role="presentation"
    >
      <div
        onClick={() => respond(false)}
        aria-hidden
        className="fixed inset-0 bg-black/70 backdrop-blur-sm animate-fade-in"
      />

      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-desc"
        className="relative w-full max-w-md overflow-hidden rounded-2xl border border-line bg-surface p-5 shadow-2xl animate-pop"
      >
        <button
          type="button"
          onClick={() => respond(false)}
          aria-label="Close dialog"
          className="absolute right-3.5 top-3.5 inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted transition hover:bg-elevated hover:text-ink"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-start gap-4">
          <div
            className={cn(
              'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border',
              isDanger
                ? 'border-danger/30 bg-danger/15 text-danger'
                : 'border-warning/30 bg-warning/15 text-warning'
            )}
          >
            <Icon className="h-5 w-5" aria-hidden />
          </div>

          <div className="min-w-0 flex-1 pr-4">
            <h3
              id="confirm-dialog-title"
              className="text-base font-semibold text-ink"
            >
              {options.title}
            </h3>
            <p
              id="confirm-dialog-desc"
              className="mt-1.5 text-sm leading-relaxed text-muted"
            >
              {options.message}
            </p>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5 border-t border-line pt-4">
          <Button variant="secondary" onClick={() => respond(false)}>
            {options.cancelLabel ?? 'Cancel'}
          </Button>
          <Button
            variant={isDanger ? 'danger' : 'primary'}
            onClick={() => respond(true)}
            autoFocus
          >
            {options.confirmLabel ?? 'Confirm'}
          </Button>
        </div>
      </div>
    </div>
  );
}