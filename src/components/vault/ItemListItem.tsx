import { KeyRound, Star, User } from 'lucide-react';
import type { MouseEvent } from 'react';

import { useClipboard } from '@/hooks/useClipboard';
import { cn } from '@/lib/utils';
import { ItemIcon } from './ItemIcon';
import type { DecryptedVaultItem } from '@/types/vault';

interface Props {
  item: DecryptedVaultItem;
  active: boolean;
  onClick: () => void;
}

function subtitleOf(item: DecryptedVaultItem): string {
  const p = item.payload;
  if (p.type === 'login') return p.login.username || p.login.uris[0]?.uri || '';
  if (p.type === 'identity') {
    return [p.identity.firstName, p.identity.lastName].filter(Boolean).join(' ');
  }
  if (p.type === 'card') {
    const last4 = p.card.number.slice(-4);
    return last4 ? `${p.card.brand} •••• ${last4}` : p.card.brand;
  }
  if (p.type === 'sshKey') return p.sshKey.fingerprint;
  return '';
}

export function ItemListItem({ item, active, onClick }: Props) {
  const { copy } = useClipboard();
  const sub = subtitleOf(item);
  const loginData = item.payload.type === 'login' ? item.payload.login : null;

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
        'group relative flex w-full cursor-pointer items-center gap-3 border-b border-line/50 px-3.5 py-3 text-left transition-all duration-150',
        active
          ? 'bg-brand/15 backdrop-blur-xs shadow-[inset_3px_0_0_var(--lc-brand)]'
          : 'bg-surface/45 backdrop-blur-[1px] hover:bg-elevated/80'
      )}
    >
      <div className="transition-transform duration-150 group-hover:scale-105">
        <ItemIcon type={item.type} size="sm" />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span
            className={cn(
              'truncate text-sm font-medium transition-colors',
              active ? 'text-brand' : 'text-ink group-hover:text-ink'
            )}
          >
            {item.payload.name || '(No name)'}
          </span>
          {item.favorite && (
            <Star
              className="h-3 w-3 shrink-0 fill-amber-400 text-amber-400"
              aria-label="Favorite"
            />
          )}
        </div>
        {sub && <div className="truncate text-xs text-muted">{sub}</div>}
      </div>

      {loginData && (
        <div className="flex shrink-0 items-center gap-1 opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus-within:opacity-100">
          {loginData.username && (
            <button
              type="button"
              onClick={(e) => handleQuickCopy(e, loginData.username, 'Username')}
              title="Copy username"
              aria-label="Copy username"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-line bg-surface text-muted transition hover:border-brand/50 hover:text-ink"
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
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-line bg-surface text-muted transition hover:border-brand/50 hover:text-ink"
            >
              <KeyRound className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}