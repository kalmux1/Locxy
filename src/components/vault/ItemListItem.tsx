import { ChevronRight, KeyRound, Lock, Star, User } from 'lucide-react';
import type { MouseEvent } from 'react';

import { useClipboard } from '@/hooks/useClipboard';
import { cn } from '@/lib/utils';
import { ItemIcon } from './ItemIcon';
import { ITEM_TYPE_LABELS, type DecryptedVaultItem } from '@/types/vault';

interface Props {
  item: DecryptedVaultItem;
  active: boolean;
  onClick: () => void;
}

function subtitleOf(item: DecryptedVaultItem): string {
  const p = item.payload;
  if (p.type === 'login') return p.login.username || p.login.uris[0]?.uri || 'No username';
  if (p.type === 'identity') {
    const fullName = [p.identity.firstName, p.identity.lastName].filter(Boolean).join(' ');
    return fullName || p.identity.email || ITEM_TYPE_LABELS.identity;
  }
  if (p.type === 'card') {
    const last4 = p.card.number.slice(-4);
    return last4 ? `${p.card.brand.toUpperCase()} •••• ${last4}` : p.card.brand.toUpperCase();
  }
  if (p.type === 'sshKey') return p.sshKey.fingerprint || ITEM_TYPE_LABELS.sshKey;
  return ITEM_TYPE_LABELS.note;
}

export function ItemListItem({ item, active, onClick }: Props) {
  const { copy } = useClipboard();
  const sub = subtitleOf(item);
  const loginData = item.payload.type === 'login' ? item.payload.login : null;
  const isProtected = item.payload.reprompt === 1;

  const handleQuickCopy = (e: MouseEvent, value: string, label: string) => {
    e.stopPropagation();
    void copy(value, label);
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick();
        }
      }}
      aria-current={active ? 'true' : undefined}
      className={cn(
        'group flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border p-4 text-left transition-all duration-150',
        active
          ? 'border-brand/60 bg-brand/10 shadow-[inset_3px_0_0_var(--lc-brand)]'
          : 'border-line bg-surface hover:border-brand/40 hover:bg-elevated/60 active:scale-[0.995]'
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3.5">
        <ItemIcon type={item.type} size="md" />

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span
              className={cn(
                'truncate text-sm font-semibold',
                active ? 'text-brand' : 'text-ink'
              )}
            >
              {item.payload.name || '(No name)'}
            </span>
            {item.favorite && (
              <Star
                className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-400"
                aria-label="Favorite"
              />
            )}
            {isProtected && (
              <Lock
                className="h-3 w-3 shrink-0 text-brand"
                aria-label="Master password re-prompt enabled"
              />
            )}
          </div>
          <div className="mt-0.5 truncate text-xs text-muted">{sub}</div>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {loginData && !isProtected && (
          <>
            {loginData.username && (
              <button
                type="button"
                onClick={(e) => handleQuickCopy(e, loginData.username, 'Username')}
                title="Copy username"
                aria-label="Copy username"
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-line bg-elevated text-muted transition hover:border-brand/50 hover:text-ink"
              >
                <User className="h-3.5 w-3.5" />
              </button>
            )}
            {loginData.password && (
              <button
                type="button"
                onClick={(e) => handleQuickCopy(e, loginData.password, 'Password')}
                title="Copy password"
                aria-label="Copy password"
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-line bg-elevated text-muted transition hover:border-brand/50 hover:text-ink"
              >
                <KeyRound className="h-3.5 w-3.5" />
              </button>
            )}
          </>
        )}

        <ChevronRight
          className={cn(
            'h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5',
            active ? 'text-brand' : 'text-muted/70'
          )}
          aria-hidden
        />
      </div>
    </div>
  );
}