import { CreditCard, FileText, Fingerprint, Key, Terminal } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ItemType } from '@/types/vault';

const MAP = {
  login:    { icon: Key,         color: 'text-iris-400',    bg: 'bg-iris-500/10' },
  card:     { icon: CreditCard,  color: 'text-aqua-400',    bg: 'bg-aqua-500/10' },
  identity: { icon: Fingerprint, color: 'text-amber-400',   bg: 'bg-amber-500/10' },
  note:     { icon: FileText,    color: 'text-emerald-400', bg: 'bg-emerald-500/10' },
  sshKey:   { icon: Terminal,    color: 'text-rose-400',    bg: 'bg-rose-500/10' }
} as const;

interface Props {
  type: ItemType;
  size?: 'sm' | 'md' | 'lg';
}

const SIZES = {
  sm: 'h-8 w-8 rounded-md',
  md: 'h-10 w-10 rounded-lg',
  lg: 'h-12 w-12 rounded-xl'
} as const;

const ICON_SIZES = { sm: 'h-4 w-4', md: 'h-5 w-5', lg: 'h-6 w-6' } as const;

export function ItemIcon({ type, size = 'md' }: Props) {
  const entry = MAP[type];
  const Icon = entry.icon;
  return (
    <div className={cn('flex shrink-0 items-center justify-center', SIZES[size], entry.bg)}>
      <Icon className={cn(ICON_SIZES[size], entry.color)} aria-hidden />
    </div>
  );
}