import {
  ArrowLeft,
  CreditCard,
  FileText,
  Folder as FolderIcon,
  Key,
  Pencil,
  Plus,
  RotateCcw,
  ShieldCheck,
  Star,
  Terminal,
  Trash2,
  X
} from 'lucide-react';

import { Logo } from '@/components/ui/Logo';
import { cn } from '@/lib/utils';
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

  const item = selectedId ? items.find((i) => i.id === selectedId) ?? null : null;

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

  const handleTrash = async () => {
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
          <h1 className="truncate text-sm font-semibold text-ink">
            {item.payload.name || '(No name)'}
          </h1>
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
              onClick={() => openEdit(item.id, item.type)}
              aria-label="Edit item"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted transition hover:bg-elevated hover:text-ink"
            >
              <Pencil className="h-4 w-4" aria-hidden />
            </button>
            <button
              type="button"
              onClick={handleTrash}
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
          {item.payload.type === 'login' && <LoginDetail item={item as never} />}
          {item.payload.type === 'card' && <CardDetail item={item as never} />}
          {item.payload.type === 'identity' && <IdentityDetail item={item as never} />}
          {item.payload.type === 'note' && <NoteDetail item={item as never} />}
          {item.payload.type === 'sshKey' && <SshKeyDetail item={item as never} />}

          {item.payload.customFields.length > 0 && (
            <section className="rounded-xl border border-line card-surface p-4">
              <h3 className="mb-3 text-[10px] font-semibold uppercase tracking-wider text-muted">
                Custom fields
              </h3>
              <div className="space-y-2">
                {item.payload.customFields.map((cf, i) => (
                  <div key={i} className="flex items-center gap-2 text-sm">
                    <span className="w-1/3 shrink-0 truncate text-xs text-muted">{cf.name}</span>
                    <span className="min-w-0 flex-1 truncate text-ink">
                      {cf.type === 'boolean' ? (cf.value === 'true' ? 'Yes' : 'No') : cf.value}
                    </span>
                  </div>
                ))}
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
    </div>
  );
}