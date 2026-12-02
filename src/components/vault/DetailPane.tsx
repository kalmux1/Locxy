import {
  ArrowLeft,
  CreditCard,
  Eye,
  EyeOff,
  FileText,
  Folder as FolderIcon,
  Key,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  ShieldCheck,
  Star,
  Terminal,
  Trash2,
  X
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Logo } from '@/components/ui/Logo';
import { Modal } from '@/components/ui/Modal';
import { cn } from '@/lib/utils';
import { unlock } from '@/services/authService';
import { confirmAction } from '@/store/useConfirmStore';
import { useVaultStore } from '@/store/useVaultStore';
import { useModalStore } from '@/store/useModalStore';
import {
  deleteItemPermanently,
  moveToTrash,
  restoreFromTrash,
  setFavorite
} from '@/services/vaultService';
import { toast } from '@/store/useToastStore';
import { CopyButton } from './CopyButton';
import { ItemIcon } from './ItemIcon';
import { LoginDetail } from './detail/LoginDetail';
import { CardDetail } from './detail/CardDetail';
import { IdentityDetail } from './detail/IdentityDetail';
import { NoteDetail } from './detail/NoteDetail';
import { SshKeyDetail } from './detail/SshKeyDetail';

function formatDate(ms: number): string {
  return new Date(ms).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
}

export function DetailPane() {
  const selectedId = useVaultStore((s) => s.selectedItemId);
  const items = useVaultStore((s) => s.items);
  const folders = useVaultStore((s) => s.folders);
  const setSelectedId = useVaultStore((s) => s.setSelectedItemId);
  const userId = useVaultStore((s) => s.user?.uid);
  const openEdit = useModalStore((s) => s.openEditItem);
  const openCreate = useModalStore((s) => s.openCreateItem);

  const [verifiedItemId, setVerifiedItemId] = useState<string | null>(null);
  const [revealedCustomFields, setRevealedCustomFields] = useState<Record<number, boolean>>({});
  const [repromptOpen, setRepromptOpen] = useState(false);
  const [repromptReason, setRepromptReason] = useState('');
  const [repromptPassword, setRepromptPassword] = useState('');
  const [repromptError, setRepromptError] = useState<string | null>(null);
  const [repromptLoading, setRepromptLoading] = useState(false);
  const repromptResolverRef = useRef<((ok: boolean) => void) | null>(null);

  useEffect(() => {
    setVerifiedItemId(null);
    setRevealedCustomFields({});
  }, [selectedId]);

  const item = selectedId ? items.find((i) => i.id === selectedId) ?? null : null;

  const requestReprompt = useCallback(
    (reason: string): Promise<boolean> => {
      if (!item || item.payload.reprompt !== 1 || verifiedItemId === item.id) {
        return Promise.resolve(true);
      }
      if (repromptResolverRef.current) {
        repromptResolverRef.current(false);
      }
      setRepromptReason(reason);
      setRepromptPassword('');
      setRepromptError(null);
      setRepromptOpen(true);

      return new Promise<boolean>((resolve) => {
        repromptResolverRef.current = resolve;
      });
    },
    [item, verifiedItemId]
  );

  const closeReprompt = (ok: boolean) => {
    setRepromptOpen(false);
    setRepromptPassword('');
    setRepromptError(null);
    const resolve = repromptResolverRef.current;
    repromptResolverRef.current = null;
    resolve?.(ok);
  };

  const handleRepromptSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!item) return;
    setRepromptLoading(true);
    setRepromptError(null);
    try {
      await unlock(repromptPassword);
      setVerifiedItemId(item.id);
      closeReprompt(true);
    } catch (err) {
      setRepromptError(err instanceof Error ? err.message : 'Incorrect master password');
    } finally {
      setRepromptLoading(false);
    }
  };

  if (!item || !userId) {
    const activeCount = items.filter((i) => i.deletedAt === null).length;

    return (
      <div className="grid h-full w-full place-items-center bg-vault-grid px-6 py-10">
        <div className="w-full max-w-md text-center animate-rise">
          <div className="relative mx-auto mb-5 inline-flex">
            <div
              className="absolute -inset-3 rounded-3xl bg-brand/20 blur-xl"
              aria-hidden
            />
            <Logo size="lg" className="relative animate-float" />
          </div>

          <h2 className="text-xl font-semibold tracking-tight text-ink">
            Zero-Knowledge Vault Ready
          </h2>
          <p className="mt-1.5 text-sm text-muted">
            Select an entry from the list to inspect credentials, or create a new encrypted record.
          </p>

          <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-line bg-surface/90 px-3.5 py-1.5 text-xs text-muted shadow-sm">
            <ShieldCheck className="h-3.5 w-3.5 text-success" aria-hidden />
            <span>
              <strong className="font-semibold text-ink">{activeCount}</strong>{' '}
              {activeCount === 1 ? 'item' : 'items'} encrypted in RAM
            </span>
          </div>

          <div className="mt-7 grid grid-cols-2 gap-2.5 text-left sm:grid-cols-4">
            {(
              [
                { type: 'login', label: 'Login', icon: Key, color: 'text-iris-400' },
                { type: 'card', label: 'Card', icon: CreditCard, color: 'text-aqua-400' },
                { type: 'note', label: 'Note', icon: FileText, color: 'text-emerald-400' },
                { type: 'sshKey', label: 'SSH Key', icon: Terminal, color: 'text-rose-400' }
              ] as const
            ).map(({ type, label, icon: Icon, color }) => (
              <button
                key={type}
                type="button"
                onClick={() => openCreate(type)}
                className="group flex flex-col items-center gap-2 rounded-xl border border-line bg-surface/90 p-3 text-center transition-all duration-150 hover:-translate-y-0.5 hover:border-brand/50 hover:bg-elevated"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-elevated transition-colors group-hover:bg-surface">
                  <Icon className={cn('h-4 w-4', color)} aria-hidden />
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-ink">
                  <Plus className="h-3 w-3 text-muted" aria-hidden />
                  {label}
                </span>
              </button>
            ))}
          </div>

          <p className="mt-6 text-xs text-muted/80">
            Press <kbd className="rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-[11px] text-ink">⌘K</kbd> or <kbd className="rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-[11px] text-ink">Ctrl+K</kbd> anywhere for quick navigation
          </p>
        </div>
      </div>
    );
  }

  const folder = item.folderId ? folders.find((f) => f.id === item.folderId) : null;
  const inTrash = item.deletedAt !== null;

  const handleFavorite = async () => {
    try {
      await setFavorite(userId, item.id, !item.favorite);
    } catch {
      toast.error('Could not update favorite', 'Please check your connection and try again.');
    }
  };

  const handleEdit = async () => {
    if (!(await requestReprompt('edit this protected item'))) return;
    openEdit(item.id, item.type);
  };

  const handleTrash = async () => {
    if (!(await requestReprompt('move this protected item to trash'))) return;
    try {
      await moveToTrash(userId, item.id);
      setSelectedId(null);
      toast.success('Moved to trash', 'Items in Trash are permanently purged after 30 days.');
    } catch {
      toast.error('Could not move to trash');
    }
  };

  const handleRestore = async () => {
    try {
      await restoreFromTrash(userId, item.id);
      setSelectedId(null);
      toast.success('Item restored to vault');
    } catch {
      toast.error('Could not restore item');
    }
  };

  const handleDeleteForever = async () => {
    const confirmed = await confirmAction({
      title: 'Delete permanently?',
      message: `"${item.payload.name || 'This item'}" will be wiped from Firestore forever. This action cannot be undone.`,
      confirmLabel: 'Delete forever',
      variant: 'danger'
    });
    if (!confirmed) return;

    try {
      await deleteItemPermanently(userId, item.id);
      setSelectedId(null);
      toast.success('Permanently deleted');
    } catch {
      toast.error('Could not delete item', 'Firestore rejected the request or you are offline.');
    }
  };

  return (
    <div className="flex h-full w-full min-w-0 flex-col animate-fade-in">
      <div className="flex shrink-0 items-center gap-2.5 border-b border-line bg-surface px-3 py-2.5 md:px-5">
        <button
          type="button"
          onClick={() => setSelectedId(null)}
          aria-label="Back to list"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted transition hover:bg-elevated hover:text-ink md:hidden"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>

        <ItemIcon type={item.type} size="sm" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <h1 className="truncate text-sm font-semibold text-ink">
              {item.payload.name || '(No name)'}
            </h1>
            {item.payload.reprompt === 1 && (
              <span
                title="Master password re-prompt enabled"
                className="inline-flex items-center gap-0.5 rounded bg-brand/15 px-1.5 py-0.5 text-[10px] font-medium text-brand"
              >
                <Lock className="h-2.5 w-2.5" aria-hidden />
                Protected
              </span>
            )}
          </div>
          {folder && (
            <p className="flex items-center gap-1 truncate text-[11px] text-muted">
              <FolderIcon className="h-3 w-3" aria-hidden /> {folder.name}
            </p>
          )}
        </div>

        {!inTrash && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleFavorite}
              aria-label="Toggle favorite"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted transition hover:bg-elevated hover:text-ink"
            >
              <Star
                className={cn('h-4 w-4 transition-transform active:scale-125', item.favorite && 'fill-amber-400 text-amber-400')}
                aria-hidden
              />
            </button>
            <button
              type="button"
              onClick={() => void handleEdit()}
              aria-label="Edit item"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted transition hover:bg-elevated hover:text-ink"
            >
              <Pencil className="h-4 w-4" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => void handleTrash()}
              aria-label="Move to trash"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted transition hover:bg-danger/10 hover:text-danger"
            >
              <Trash2 className="h-4 w-4" aria-hidden />
            </button>
          </div>
        )}

        {inTrash && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleRestore}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-elevated px-3 text-xs font-medium text-ink transition hover:bg-raised"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Restore
            </button>
            <button
              type="button"
              onClick={handleDeleteForever}
              aria-label="Delete permanently"
              title="Delete permanently"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-danger/30 bg-danger/10 px-3 text-xs font-medium text-danger transition hover:bg-danger hover:text-white"
            >
              <X className="h-3.5 w-3.5" aria-hidden /> Delete forever
            </button>
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto bg-vault-grid scrollbar-thin">
        <div className="mx-auto max-w-2xl space-y-4 px-3 py-4 animate-rise md:px-6 md:py-6">
          {item.payload.type === 'login' && (
            <LoginDetail item={item as never} onRequestUnlock={requestReprompt} />
          )}
          {item.payload.type === 'card' && (
            <CardDetail item={item as never} onRequestUnlock={requestReprompt} />
          )}
          {item.payload.type === 'identity' && <IdentityDetail item={item as never} />}
          {item.payload.type === 'note' && <NoteDetail item={item as never} />}
          {item.payload.type === 'sshKey' && (
            <SshKeyDetail item={item as never} onRequestUnlock={requestReprompt} />
          )}

          {item.payload.customFields.length > 0 && (
            <section className="rounded-xl border border-line card-surface p-4">
              <h3 className="mb-3 text-[10px] font-semibold uppercase tracking-wider text-muted">
                Custom fields
              </h3>
              <div className="space-y-2">
                {item.payload.customFields.map((cf, i) => {
                  const isHidden = cf.type === 'hidden';
                  const isRevealed = Boolean(revealedCustomFields[i]);
                  const displayValue =
                    cf.type === 'boolean'
                      ? cf.value === 'true'
                        ? 'Yes'
                        : 'No'
                      : isHidden && !isRevealed
                        ? '•'.repeat(12)
                        : cf.value;

                  return (
                    <div key={i} className="flex items-center gap-2 text-sm">
                      <span className="w-1/3 shrink-0 truncate text-xs text-muted">{cf.name}</span>
                      <span
                        className={cn(
                          'min-w-0 flex-1 truncate text-ink',
                          isHidden && 'font-mono'
                        )}
                      >
                        {displayValue}
                      </span>
                      {isHidden && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (isRevealed) {
                              setRevealedCustomFields((prev) => ({ ...prev, [i]: false }));
                              return;
                            }
                            if (await requestReprompt(`reveal "${cf.name}"`)) {
                              setRevealedCustomFields((prev) => ({ ...prev, [i]: true }));
                            }
                          }}
                          aria-label={isRevealed ? 'Hide field' : 'Show field'}
                          className="inline-flex h-8 w-8 items-center justify-center rounded text-muted hover:bg-elevated hover:text-ink"
                        >
                          {isRevealed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      )}
                      {cf.type !== 'boolean' && cf.value && (
                        <CopyButton
                          value={cf.value}
                          label={cf.name || 'Custom field'}
                          onBeforeCopy={
                            isHidden ? () => requestReprompt(`copy "${cf.name}"`) : undefined
                          }
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {item.payload.type !== 'note' && item.payload.notes && (
            <section className="rounded-xl border border-line card-surface p-4">
              <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted">
                Notes
              </h3>
              <pre className="whitespace-pre-wrap wrap-break-word font-sans text-sm text-ink">
                {item.payload.notes}
              </pre>
            </section>
          )}

          <section className="rounded-xl border border-line card-surface p-4">
            <dl className="grid grid-cols-2 gap-2 text-xs">
              <dt className="text-muted">Created</dt>
              <dd className="text-ink">{formatDate(item.createdAt)}</dd>
              <dt className="text-muted">Last updated</dt>
              <dd className="text-ink">{formatDate(item.updatedAt)}</dd>
            </dl>
          </section>
        </div>
      </div>

      {/* Master Password Re-Prompt Modal */}
      <Modal
        open={repromptOpen}
        onClose={() => closeReprompt(false)}
        title="Master password verification"
        size="sm"
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => closeReprompt(false)}
              disabled={repromptLoading}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="reprompt-verify-form"
              variant="primary"
              loading={repromptLoading}
              disabled={!repromptPassword}
            >
              Verify
            </Button>
          </>
        }
      >
        <form id="reprompt-verify-form" onSubmit={handleRepromptSubmit} className="space-y-3">
          <p className="text-xs leading-relaxed text-muted">
            Enter your master password to <strong className="text-ink">{repromptReason}</strong>.
          </p>
          <Input
            label="Master password"
            type="password"
            value={repromptPassword}
            onChange={(e) => setRepromptPassword(e.target.value)}
            autoFocus
            required
          />
          {repromptError && <p className="text-xs text-danger">{repromptError}</p>}
        </form>
      </Modal>
    </div>
  );
}